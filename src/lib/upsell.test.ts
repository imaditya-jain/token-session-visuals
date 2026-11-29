import { describe, expect, it } from "vitest";

import type { Product } from "@/lib/types";
import { MAX_UPSELL_ITEMS, rankUpsell } from "@/lib/upsell";

const product = (slug: string, overrides: Partial<Product> = {}, withVariant = true): Product => ({
  id: slug,
  slug,
  name: slug,
  category: "Indoor plants",
  price: 20,
  image: `/${slug}.jpg`,
  light: "",
  size: "",
  inStock: true,
  ...(withVariant ? { variantId: `gid://shopify/ProductVariant/${slug}` } : {}),
  collectionSlugs: [],
  ...overrides,
});

describe("rankUpsell", () => {
  it("puts Shopify's recommendations first, in order", () => {
    const catalogue = [product("a"), product("b"), product("c")];
    const result = rankUpsell({ inCart: [], recommended: ["c", "a"], catalogue });
    expect(result.map((item) => item.slug)).toEqual(["c", "a"]);
  });

  it("never suggests what is already in the cart", () => {
    const catalogue = [product("a"), product("b")];
    expect(
      rankUpsell({ inCart: ["a"], recommended: ["a", "b"], catalogue }).map((i) => i.slug),
    ).toEqual(["b"]);
  });

  it("skips sold-out products and products that cannot be added to a cart", () => {
    const catalogue = [
      product("sold-out", { inStock: false }),
      product("no-variant", {}, false),
      product("ok"),
    ];
    const result = rankUpsell({
      inCart: [],
      recommended: ["sold-out", "no-variant", "ok"],
      catalogue,
    });
    expect(result.map((i) => i.slug)).toEqual(["ok"]);
  });

  it("fills with care products when there are no recommendations", () => {
    const catalogue = [
      product("fern"),
      product("terracotta-pot", { category: "Pots" }),
      product("plant-food", { category: "Care" }),
    ];
    const result = rankUpsell({ inCart: ["fern"], recommended: [], catalogue });
    expect(result.map((i) => i.slug)).toEqual(["terracotta-pot", "plant-food"]);
  });

  it("returns at most the limit and no duplicates", () => {
    const catalogue = ["a", "b", "c", "d", "e"].map((s) => product(s));
    const result = rankUpsell({
      inCart: [],
      recommended: ["a", "a", "b", "c", "d", "e"],
      catalogue,
    });
    expect(result).toHaveLength(MAX_UPSELL_ITEMS);
    expect(new Set(result.map((i) => i.slug)).size).toBe(MAX_UPSELL_ITEMS);
  });

  it("ignores recommendations the catalogue does not know", () => {
    expect(rankUpsell({ inCart: [], recommended: ["ghost"], catalogue: [product("a")] })).toEqual(
      [],
    );
  });
});
