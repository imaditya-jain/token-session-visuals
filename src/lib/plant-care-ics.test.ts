import { describe, expect, it } from "vitest";

import type { CarePlantDto } from "@/lib/plant-care";
import { plantCareCalendar } from "@/lib/plant-care-ics";

const plant = (overrides: Partial<CarePlantDto> = {}): CarePlantDto => ({
  id: "abc",
  commonName: 'Monstera, "Swiss cheese"',
  scientificName: null,
  nickname: "",
  advice: null,
  waterEveryDays: 7,
  feedEveryDays: null,
  lastWatered: "2026-03-01T08:00:00.000Z",
  lastFed: null,
  remindUntil: null,
  nextWater: null,
  nextFeed: null,
  sources: [],
  products: [],
  createdAt: "2026-03-01T08:00:00.000Z",
  ...overrides,
});

describe("plantCareCalendar", () => {
  const now = new Date("2026-03-02T10:00:00Z");

  it("writes one repeating all-day event per task that has an interval", () => {
    const ics = plantCareCalendar([plant()], now);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260308");
    expect(ics).toContain("RRULE:FREQ=DAILY;INTERVAL=7");
    expect(ics).toContain("UID:abc-water@fernwood");
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapes text and uses CRLF line endings", () => {
    const ics = plantCareCalendar([plant()], now);
    expect(ics).toContain('SUMMARY:Water: Monstera\\, "Swiss cheese"');
    expect(ics.split("\r\n").every((line) => line.length <= 75)).toBe(true);
  });

  it("escapes semicolons and backslashes", () => {
    const ics = plantCareCalendar([plant({ nickname: "a;b\\c" })], now);
    expect(ics).toContain("SUMMARY:Water: a\\;b\\\\c");
  });

  it("starts an overdue task today", () => {
    const ics = plantCareCalendar([plant({ lastWatered: "2026-01-01T08:00:00.000Z" })], now);
    expect(ics).toContain("DTSTART;VALUE=DATE:20260302");
  });

  it("skips tasks without an interval", () => {
    expect(plantCareCalendar([plant({ waterEveryDays: null })], now)).not.toContain("BEGIN:VEVENT");
  });

  it("folds long names", () => {
    const ics = plantCareCalendar([plant({ nickname: "x".repeat(200) })], now);
    expect(ics).toContain("\r\n x");
    expect(ics.split("\r\n").every((line) => new TextEncoder().encode(line).length <= 75)).toBe(
      true,
    );
  });

  it("ends the repeat on the chosen reminder end date", () => {
    const ics = plantCareCalendar([plant({ remindUntil: "2026-06-02T10:00:00.000Z" })], now);
    expect(ics).toContain("RRULE:FREQ=DAILY;INTERVAL=7;UNTIL=20260602");
  });

  it("leaves out a task whose reminder period is already over", () => {
    const ics = plantCareCalendar([plant({ remindUntil: "2026-03-05T10:00:00.000Z" })], now);
    expect(ics).not.toContain("BEGIN:VEVENT");
  });

  it("starts feeding on the day a never-fed plant was added", () => {
    const ics = plantCareCalendar(
      [plant({ feedEveryDays: 30, createdAt: "2026-03-05T10:00:00.000Z" })],
      now,
    );
    expect(ics).toContain("UID:abc-feed@fernwood");
    expect(ics).toMatch(/DTSTART;VALUE=DATE:20260305\r\nRRULE:FREQ=DAILY;INTERVAL=30/);
  });
});
