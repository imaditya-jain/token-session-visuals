import { describe, expect, it } from "vitest";

import { freeShippingProgress, toCents } from "@/lib/cart";

describe("toCents", () => {
  it("reads Shopify decimal strings exactly", () => {
    expect(toCents("49.0")).toBe(4900);
    expect(toCents("12.5")).toBe(1250);
    expect(toCents("7")).toBe(700);
    expect(toCents("0.07")).toBe(7);
    expect(toCents("19.999")).toBe(1999);
  });
  it("refuses anything that is not an amount", () => {
    expect(toCents("")).toBeNull();
    expect(toCents("-5")).toBeNull();
    expect(toCents("abc")).toBeNull();
  });
});

describe("freeShippingProgress", () => {
  it("says how much is left and how full the bar is", () => {
    expect(freeShippingProgress("49.0", 70)).toEqual({ remainingCents: 2100, ratio: 0.7 });
  });
  it("is complete at or above the threshold", () => {
    expect(freeShippingProgress("70.00", 70)).toEqual({ remainingCents: 0, ratio: 1 });
    expect(freeShippingProgress("120.0", 70)).toEqual({ remainingCents: 0, ratio: 1 });
  });
  it("gives nothing for an unreadable amount", () => {
    expect(freeShippingProgress("n/a", 70)).toBeNull();
  });
});
