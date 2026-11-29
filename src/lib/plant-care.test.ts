import { describe, expect, it } from "vitest";

import {
  createCarePlantSchema,
  dueState,
  FEED_DAYS,
  intervalFromRange,
  nextDue,
  updateCarePlantSchema,
  WATER_DAYS,
} from "@/lib/plant-care";

describe("nextDue", () => {
  it("adds the interval to the last time", () => {
    const last = new Date("2026-03-01T08:00:00Z");
    expect(nextDue(last, 7)?.toISOString()).toBe("2026-03-08T08:00:00.000Z");
  });
  it("is null without an interval or a last time", () => {
    expect(nextDue(new Date(), null)).toBeNull();
    expect(nextDue(null, 7)).toBeNull();
  });
});

describe("dueState", () => {
  const now = new Date(2026, 2, 10, 15, 0);
  it("classifies by calendar day", () => {
    expect(dueState(new Date(2026, 2, 9, 23, 0), now)).toBe("overdue");
    expect(dueState(new Date(2026, 2, 10, 7, 0), now)).toBe("today");
    expect(dueState(new Date(2026, 2, 12, 7, 0), now)).toBe("soon");
    expect(dueState(new Date(2026, 2, 20), now)).toBe("later");
    expect(dueState(null, now)).toBe("none");
  });
});

describe("intervalFromRange", () => {
  it("uses the middle of a range, rounded", () => {
    expect(intervalFromRange(7, 10, WATER_DAYS)).toBe(9);
    expect(intervalFromRange(14, 21, WATER_DAYS)).toBe(18);
  });
  it("accepts a single bound", () => {
    expect(intervalFromRange(3, null, WATER_DAYS)).toBe(3);
    expect(intervalFromRange(null, 30, FEED_DAYS)).toBe(30);
  });
  it("gives null rather than inventing a schedule", () => {
    expect(intervalFromRange(null, null, WATER_DAYS)).toBeNull();
    expect(intervalFromRange(0, 0, WATER_DAYS)).toBeNull();
    expect(intervalFromRange(Number.NaN, 5, WATER_DAYS)).toBe(5);
    expect(intervalFromRange(500, 900, WATER_DAYS)).toBeNull();
  });
  it("keeps feeding at least weekly", () => {
    expect(intervalFromRange(7, 7, FEED_DAYS)).toBe(7);
    expect(intervalFromRange(5, 5, FEED_DAYS)).toBe(7);
  });
});

describe("schemas", () => {
  const valid = {
    commonName: "Monstera",
    scientificName: null,
    nickname: "",
    advice: null,
    waterEveryDays: 7,
    feedEveryDays: 30,
    lastWatered: "2026-03-01T08:00:00.000Z",
    lastFed: null,
    sources: [{ title: "RHS", url: "https://www.rhs.org.uk/x" }],
    productHandles: [{ handle: "neem-oil-plant-spray", reason: "For pests." }],
  };
  it("accepts a good plan", () => {
    expect(createCarePlantSchema.safeParse(valid).success).toBe(true);
  });
  it("rejects http sources, absurd intervals and bad handles", () => {
    expect(
      createCarePlantSchema.safeParse({ ...valid, sources: [{ title: "x", url: "http://a.b" }] })
        .success,
    ).toBe(false);
    expect(createCarePlantSchema.safeParse({ ...valid, waterEveryDays: 0 }).success).toBe(false);
    expect(createCarePlantSchema.safeParse({ ...valid, feedEveryDays: 3 }).success).toBe(false);
    expect(
      createCarePlantSchema.safeParse({
        ...valid,
        productHandles: [{ handle: "../x", reason: "" }],
      }).success,
    ).toBe(false);
  });
  it("update needs at least one change", () => {
    expect(updateCarePlantSchema.safeParse({}).success).toBe(false);
    expect(updateCarePlantSchema.safeParse({ action: "watered" }).success).toBe(true);
    expect(updateCarePlantSchema.safeParse({ action: "burn" }).success).toBe(false);
  });
});
