import "server-only";

import { Schema, type Types } from "mongoose";

import { defineModel } from "@/server/db/define-model";

export type CarePlantRecord = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  commonName: string;
  scientificName: string | null;
  nickname: string;
  /** Care facts found for the species (text only; the photo is never stored). */
  advice: Record<string, string> | null;
  waterEveryDays: number | null;
  feedEveryDays: number | null;
  lastWatered: Date;
  lastFed: Date | null;
  /** Reminders stop after this day (the person picks 3 months, 6 months, a year or a custom length). `null` = no end. */
  remindUntil: Date | null;
  sources: { title: string; url: string }[];
  /** Handles only: price and stock are read live when the plan is shown. */
  products: { handle: string; reason: string }[];
  createdAt: Date;
};

const schema = new Schema<CarePlantRecord>({
  userId: { type: Schema.Types.ObjectId, required: true, index: true },
  commonName: { type: String, required: true, maxlength: 120 },
  scientificName: { type: String, default: null, maxlength: 160 },
  nickname: { type: String, default: "", maxlength: 60 },
  advice: { type: Schema.Types.Mixed, default: null },
  waterEveryDays: { type: Number, default: null, min: 1, max: 60 },
  feedEveryDays: { type: Number, default: null, min: 7, max: 180 },
  lastWatered: { type: Date, required: true },
  lastFed: { type: Date, default: null },
  remindUntil: { type: Date, default: null },
  sources: { type: [{ _id: false, title: String, url: String }], default: [] },
  products: { type: [{ _id: false, handle: String, reason: String }], default: [] },
  createdAt: { type: Date, required: true, default: () => new Date() },
});
schema.index({ userId: 1, createdAt: -1 });

export const CarePlant = defineModel<CarePlantRecord>("CarePlant", schema);
