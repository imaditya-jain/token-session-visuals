import "server-only";

import { Types } from "mongoose";

import { getProducts } from "@/data/catalog";
import {
  type CarePlantDto,
  type CarePreview,
  type CreateCarePlant,
  DAY_MS,
  MAX_CARE_PLANTS,
  nextDue,
  nextFeedDue,
  REMIND_MAX_DAYS,
  type UpdateCarePlant,
} from "@/lib/plant-care";
import { plantCareCalendar } from "@/lib/plant-care-ics";
import type { Product } from "@/lib/types";
import { researchCare } from "@/server/ai/plant-care";
import { prepareImage } from "@/server/ai/image";
import { analysePlantPhoto } from "@/server/ai/plant-doctor";
import { connectDb } from "@/server/db/connection";
import { CarePlant, type CarePlantRecord } from "@/server/db/models/care-plant";
import { AppError, badRequest, conflict, notFound } from "@/server/http/errors";
import { logger } from "@/server/logger";
import {
  catalogLines,
  cleanNotes,
  enforceLimits,
  plantDoctorEnabled,
} from "@/server/services/plant-doctor";

const OBJECT_ID = /^[a-f\d]{24}$/i;
/** A "last watered" time may be a little ahead of the server clock (phones differ), never days ahead. */
const CLOCK_SKEW_MS = 10 * 60 * 1000;
const RESEARCH_TIMEOUT_MS = 45_000;
const NAME_PATTERN = /^[\p{L}\p{N} '’.-]{2,80}$/u;

const bySlug = (products: Product[]) => new Map(products.map((p) => [p.slug, p]));

function hydrateProducts(
  picks: { handle: string; reason: string }[],
  catalogue: Map<string, Product>,
): { product: Product; reason: string }[] {
  return picks.flatMap((pick) => {
    const product = catalogue.get(pick.handle);
    return product ? [{ product, reason: pick.reason }] : [];
  });
}

function toDto(row: CarePlantRecord, catalogue: Map<string, Product>): CarePlantDto {
  const nextWater = nextDue(row.lastWatered, row.waterEveryDays);
  const nextFeed = nextFeedDue(row.lastFed, row.feedEveryDays, row.createdAt);
  return {
    id: String(row._id),
    commonName: row.commonName,
    scientificName: row.scientificName,
    nickname: row.nickname,
    advice: row.advice as CarePlantDto["advice"],
    waterEveryDays: row.waterEveryDays,
    feedEveryDays: row.feedEveryDays,
    lastWatered: row.lastWatered.toISOString(),
    lastFed: row.lastFed ? row.lastFed.toISOString() : null,
    remindUntil: row.remindUntil ? row.remindUntil.toISOString() : null,
    nextWater: nextWater ? nextWater.toISOString() : null,
    nextFeed: nextFeed ? nextFeed.toISOString() : null,
    sources: row.sources,
    products: hydrateProducts(row.products, catalogue),
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Works out what a plant needs. Either a photo (the plant is named from it) or a typed name, then a web lookup
 * for its care. Nothing is saved: the person reviews the schedule and confirms it first.
 */
export async function previewCare(input: {
  userId: string;
  ip: string;
  image?: Uint8Array;
  name?: string | null;
  notes?: string | null;
}): Promise<CarePreview> {
  if (!plantDoctorEnabled()) {
    throw new AppError(503, "plant_doctor_not_configured", "Plant care isn't switched on yet.");
  }
  const typed = input.name?.trim() ?? "";
  if (!input.image && !typed)
    throw badRequest("Add a photo or type the plant's name.", "input_required");
  if (typed && !NAME_PATTERN.test(typed))
    throw badRequest("Use only letters and numbers for the plant's name.", "invalid_name");

  const jpeg = input.image ? (await prepareImage(input.image)).jpeg : null;
  await enforceLimits(input.userId, input.ip);
  const catalogue = await getProducts();
  const lines = catalogLines(catalogue);

  let commonName = typed;
  let scientificName: string | null = null;
  let health = "unclear";
  let summary = "";
  if (jpeg) {
    let analysis;
    try {
      analysis = await analysePlantPhoto({ jpeg, notes: cleanNotes(input.notes), catalog: lines });
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error(
        { err: error instanceof Error ? error.message : String(error) },
        "Plant care identification failed",
      );
      throw new AppError(
        503,
        "plant_doctor_unavailable",
        "We couldn't look at your photo just now. Please try again.",
      );
    }
    const output = analysis.output;
    health = output.health;
    summary = output.summary.slice(0, 300);
    if (!typed) {
      if (!output.isPlant || !output.plant) {
        return {
          identified: false,
          commonName: "",
          scientificName: null,
          health,
          summary:
            output.photoIssue ??
            "We couldn't tell which plant this is. Try a clearer, closer photo.",
          advice: null,
          schedule: { waterEveryDays: null, feedEveryDays: null },
          sources: [],
          products: [],
        };
      }
      commonName = output.plant.commonName.slice(0, 120);
      scientificName = output.plant.scientificName?.slice(0, 160) ?? null;
    }
  }

  const research = await researchCare({
    plantName: commonName,
    scientificName,
    catalog: lines,
    timeoutMs: RESEARCH_TIMEOUT_MS,
  });
  const lookup = bySlug(catalogue);
  const picks = (research?.productPicks ?? []).filter((pick) => lookup.get(pick.handle)?.inStock);
  return {
    identified: true,
    commonName: research?.commonName ?? commonName,
    scientificName: research?.scientificName ?? scientificName,
    health,
    summary,
    advice: research?.advice ?? null,
    schedule: {
      waterEveryDays: research?.waterEveryDays ?? null,
      feedEveryDays: research?.feedEveryDays ?? null,
    },
    sources: research?.sources ?? [],
    products: hydrateProducts(picks, lookup),
  };
}

export async function listPlants(userId: string): Promise<CarePlantDto[]> {
  await connectDb();
  const [rows, products] = await Promise.all([
    CarePlant.find({ userId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .lean(),
    getProducts(),
  ]);
  const catalogue = bySlug(products);
  return rows.map((row) => toDto(row, catalogue));
}

export async function createPlant(userId: string, input: CreateCarePlant): Promise<CarePlantDto> {
  await connectDb();
  const owner = new Types.ObjectId(userId);
  if ((await CarePlant.countDocuments({ userId: owner })) >= MAX_CARE_PLANTS)
    throw conflict(
      `You can keep up to ${MAX_CARE_PLANTS} plants. Remove one to add another.`,
      "too_many_plants",
    );
  const now = Date.now();
  const lastWatered = new Date(input.lastWatered);
  const lastFed = input.lastFed ? new Date(input.lastFed) : null;
  if (
    lastWatered.getTime() > now + CLOCK_SKEW_MS ||
    (lastFed && lastFed.getTime() > now + CLOCK_SKEW_MS)
  )
    throw badRequest("The last watering or feeding can't be in the future.", "date_in_future");

  const remindUntil = reminderEnd(input.remindUntil, now);
  const catalogue = bySlug(await getProducts());
  const row = await CarePlant.create({
    userId: owner,
    commonName: input.commonName,
    scientificName: input.scientificName,
    nickname: input.nickname,
    advice: input.advice,
    waterEveryDays: input.waterEveryDays,
    feedEveryDays: input.feedEveryDays,
    lastWatered,
    lastFed,
    remindUntil,
    sources: input.sources,
    // Only products the shop really sells are kept, so nothing the client typed is ever shown as ours.
    products: input.productHandles.filter((pick) => catalogue.has(pick.handle)),
  });
  return toDto(row.toObject(), catalogue);
}

/** Checks a chosen reminder end: it must lie ahead and within REMIND_MAX_DAYS. `null` (no end) passes through. */
function reminderEnd(value: string | null, now: number): Date | null {
  if (value === null) return null;
  const end = new Date(value);
  if (end.getTime() <= now || end.getTime() > now + REMIND_MAX_DAYS * DAY_MS)
    throw badRequest(
      "Choose a reminder period between tomorrow and two years from now.",
      "invalid_reminder_end",
    );
  return end;
}

const ownedId = (id: string): string => {
  if (!OBJECT_ID.test(id)) throw notFound("We couldn't find that plant.");
  return id;
};

export async function updatePlant(
  userId: string,
  id: string,
  change: UpdateCarePlant,
): Promise<CarePlantDto> {
  await connectDb();
  const set: Record<string, unknown> = {};
  if (change.action === "watered") set["lastWatered"] = new Date();
  if (change.action === "fed") set["lastFed"] = new Date();
  if (change.nickname !== undefined) set["nickname"] = change.nickname;
  if (change.waterEveryDays !== undefined) set["waterEveryDays"] = change.waterEveryDays;
  if (change.feedEveryDays !== undefined) set["feedEveryDays"] = change.feedEveryDays;
  if (change.remindUntil !== undefined)
    set["remindUntil"] = reminderEnd(change.remindUntil, Date.now());
  const row = await CarePlant.findOneAndUpdate(
    { _id: ownedId(id), userId: new Types.ObjectId(userId) },
    { $set: set },
    { returnDocument: "after" },
  ).lean();
  if (!row) throw notFound("We couldn't find that plant.");
  return toDto(row, bySlug(await getProducts()));
}

export async function deletePlant(userId: string, id: string): Promise<void> {
  if (!OBJECT_ID.test(id)) return;
  await connectDb();
  await CarePlant.deleteOne({ _id: id, userId: new Types.ObjectId(userId) });
}

/** The person's care reminders as a calendar file (website users add it to their own calendar). */
export async function careCalendar(userId: string): Promise<string> {
  return plantCareCalendar(await listPlants(userId), new Date());
}
