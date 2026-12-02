/**
 * Plant care plans: shapes and pure date rules shared by the API, the website and the app.
 * A schedule is only ever set from what web sources say (or what the owner of the plant chooses);
 * nothing here invents an interval.
 */
import { z } from "zod";

import type { Product } from "@/lib/types";

export const MAX_CARE_PLANTS = 30;
export const WATER_DAYS = { min: 1, max: 60 } as const;
export const FEED_DAYS = { min: 7, max: 180 } as const;
export const DAY_MS = 86_400_000;

export type CareSource = { title: string; url: string };

/** The care facts found for a species, each with the pages they came from (see `sources`). */
export type CareAdvice = {
  light: string;
  humidity: string;
  /** How to water in words ("water deeply, let the top 5 cm dry"). */
  waterHow: string;
  /** What to feed with and when ("balanced liquid feed in spring and summer"). */
  feedHow: string;
  winterNote: string;
  repot: string;
  petSafety: string;
};

export type CareSchedule = {
  /** `null` when sources gave no clear interval: the person then chooses their own. */
  waterEveryDays: number | null;
  feedEveryDays: number | null;
};

export type CarePreview = {
  /** True when the plant could be named from the photo or the typed name. */
  identified: boolean;
  commonName: string;
  scientificName: string | null;
  health: string;
  summary: string;
  advice: CareAdvice | null;
  schedule: CareSchedule;
  sources: CareSource[];
  products: { product: Product; reason: string }[];
};

export type CarePlantDto = {
  id: string;
  commonName: string;
  scientificName: string | null;
  nickname: string;
  advice: CareAdvice | null;
  waterEveryDays: number | null;
  feedEveryDays: number | null;
  lastWatered: string;
  lastFed: string | null;
  /** Reminders end after this moment; `null` = they keep going. */
  remindUntil: string | null;
  nextWater: string | null;
  nextFeed: string | null;
  sources: CareSource[];
  products: { product: Product; reason: string }[];
  createdAt: string;
};

/** The next time something is due: the last time plus the interval. `null` when there is no interval. */
export function nextDue(last: Date | null, everyDays: number | null): Date | null {
  if (!last || !everyDays) return null;
  return new Date(last.getTime() + everyDays * DAY_MS);
}

/** The longest reminder period a person can choose (a little over two years, so "2 years" from any day fits). */
export const REMIND_MAX_DAYS = 740;

/** How long reminders run: the choices offered (months), plus a custom number of months in CUSTOM_MONTHS. */
export const REMIND_PRESETS = [
  { months: 3, label: "3 months" },
  { months: 6, label: "6 months" },
  { months: 12, label: "1 year" },
] as const;
export const CUSTOM_MONTHS = { min: 1, max: 24 } as const;
export const DEFAULT_REMIND_MONTHS = 6;

/**
 * The end of a reminder period of `months` starting today: the same calendar day that many months later, at the end of
 * that day (local time). A day the target month does not have (31 Jan + 1 month) becomes that month's last day.
 */
export function remindUntilFrom(now: Date, months: number): Date {
  const month = now.getMonth() + months;
  const lastDay = new Date(now.getFullYear(), month + 1, 0).getDate();
  return new Date(now.getFullYear(), month, Math.min(now.getDate(), lastDay), 23, 59, 0, 0);
}

/**
 * The next feed: the last feed plus the interval, or, for a plant never fed, the day it was added (feed it now, then
 * every interval). `null` when there is no feeding interval.
 */
export function nextFeedDue(
  lastFed: Date | null,
  everyDays: number | null,
  added: Date,
): Date | null {
  if (!everyDays) return null;
  return lastFed ? nextDue(lastFed, everyDays) : added;
}

export type DueState = "overdue" | "today" | "soon" | "later" | "none";

/** How urgent a due date is, in whole days relative to `now` (calendar-day based, so "today" means today). */
export function dueState(due: Date | null, now: Date): DueState {
  if (!due) return "none";
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(due) - startOfDay(now)) / DAY_MS);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  return days <= 2 ? "soon" : "later";
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(value)));

/**
 * One interval from a range a source gave ("every 7 to 10 days"). The middle is used and rounded; a missing,
 * zero or nonsensical range gives `null` so no reminder is invented.
 */
export function intervalFromRange(
  min: number | null | undefined,
  max: number | null | undefined,
  bounds: { min: number; max: number },
): number | null {
  const low = Number.isFinite(min) && (min as number) > 0 ? (min as number) : null;
  const high = Number.isFinite(max) && (max as number) > 0 ? (max as number) : null;
  const value = low !== null && high !== null ? (low + high) / 2 : (low ?? high);
  if (value === null) return null;
  if (value < bounds.min / 2 || value > bounds.max * 2) return null;
  return clamp(value, bounds.min, bounds.max);
}

const text = (max: number) => z.string().trim().max(max);

export const careSourceSchema = z.object({
  title: text(160),
  url: z.url().refine((value) => value.startsWith("https://"), "Sources must be https links."),
});

export const careAdviceSchema = z.object({
  light: text(240),
  humidity: text(240),
  waterHow: text(300),
  feedHow: text(300),
  winterNote: text(300),
  repot: text(240),
  petSafety: text(240),
});

export const createCarePlantSchema = z.object({
  commonName: text(120).min(1),
  scientificName: text(160).nullable(),
  nickname: text(60).default(""),
  advice: careAdviceSchema.nullable(),
  waterEveryDays: z.number().int().min(WATER_DAYS.min).max(WATER_DAYS.max).nullable(),
  feedEveryDays: z.number().int().min(FEED_DAYS.min).max(FEED_DAYS.max).nullable(),
  /** ISO timestamps; "last time" may not be in the future. */
  lastWatered: z.iso.datetime(),
  lastFed: z.iso.datetime().nullable(),
  /** When reminders stop (future, at most REMIND_MAX_DAYS ahead; checked in the service). `null` = no end. */
  remindUntil: z.iso.datetime().nullable().default(null),
  sources: z.array(careSourceSchema).max(6),
  productHandles: z
    .array(z.object({ handle: z.string().regex(/^[a-z0-9-]{1,120}$/), reason: text(200) }))
    .max(4),
});
export type CreateCarePlant = z.infer<typeof createCarePlantSchema>;

export const updateCarePlantSchema = z
  .object({
    action: z.enum(["watered", "fed"]).optional(),
    nickname: text(60).optional(),
    waterEveryDays: z.number().int().min(WATER_DAYS.min).max(WATER_DAYS.max).nullable().optional(),
    feedEveryDays: z.number().int().min(FEED_DAYS.min).max(FEED_DAYS.max).nullable().optional(),
    remindUntil: z.iso.datetime().nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, "Nothing to change.");
export type UpdateCarePlant = z.infer<typeof updateCarePlantSchema>;
