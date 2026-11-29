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
  const rank = (over: Partial<Parameters<typeof rankUpsell>[0]>) =>
    rankUpsell({ inCart: [], complementary: [], related: [], catalogue: [], ...over }).map(
      (i) => i.slug,
    );

  it("puts the merchant's complementary picks first, in order", () => {
    const catalogue = [product("a"), product("b"), product("c")];
    expect(rank({ complementary: ["c", "a"], catalogue })).toEqual(["c", "a"]);
  });

  it("prefers care products over related plants", () => {
    const catalogue = [
      product("other-plant"),
      product("terracotta-pot", { category: "Pots" }),
      product("plant-food", { category: "Care" }),
    ];
    expect(rank({ related: ["other-plant"], catalogue })).toEqual([
      "terracotta-pot",
      "plant-food",
      "other-plant",
    ]);
  });

  it("still fills with related plants when there are no care products", () => {
    const catalogue = [product("a"), product("b")];
    expect(rank({ related: ["a", "b"], catalogue })).toEqual(["a", "b"]);
  });

  it("never suggests what is already in the cart", () => {
    const catalogue = [product("a"), product("b")];
    expect(rank({ inCart: ["a"], complementary: ["a", "b"], catalogue })).toEqual(["b"]);
  });

  it("skips sold-out products and products that cannot be added to a cart", () => {
    const catalogue = [
      product("sold-out", { inStock: false }),
      product("no-variant", {}, false),
      product("ok"),
    ];
    expect(rank({ complementary: ["sold-out", "no-variant", "ok"], catalogue })).toEqual(["ok"]);
  });

  it("returns at most the limit and no duplicates", () => {
    const catalogue = ["a", "b", "c", "d", "e"].map((s) => product(s));
    const result = rank({ complementary: ["a", "a", "b"], related: ["c", "d", "e"], catalogue });
    expect(result).toHaveLength(MAX_UPSELL_ITEMS);
    expect(new Set(result).size).toBe(MAX_UPSELL_ITEMS);
  });

  it("ignores recommendations the catalogue does not know", () => {
    expect(rank({ complementary: ["ghost"], catalogue: [product("a")] })).toEqual([]);
  });
});
