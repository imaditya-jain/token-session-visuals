import "server-only";

import { getProducts } from "@/data/catalog";
import { MAX_UPSELL_ITEMS, rankUpsell, type UpsellItem } from "@/lib/upsell";
import { logger } from "@/server/logger";
import { recommendedHandles } from "@/server/shopify/recommendations";

/** Cart lines considered as the "seed" for recommendations. Each costs one cached Shopify call. */
const SEED_LINES = 2;

/**
 * Suggestions for the cart. Failure of the recommendation source never breaks the cart: the care-product
 * fallback still produces a useful row, and an empty answer simply hides the block.
 */
export async function getUpsell(
  cartHandles: readonly string[],
  /** Products that must not be suggested although they are not "in the cart" (for example, a section already shown). */
  exclude: readonly string[] = [],
): Promise<UpsellItem[]> {
  if (cartHandles.length === 0) return [];
  const catalogue = await getProducts();

  const seeds = cartHandles.slice(-SEED_LINES);
  const lists = await Promise.all(
    seeds.flatMap((handle) =>
      (["COMPLEMENTARY", "RELATED"] as const).map((intent) =>
        recommendedHandles(handle, intent).catch((error: unknown) => {
          logger.warn(
            { err: error instanceof Error ? error.message : String(error), intent },
            "Product recommendations unavailable",
          );
          return [] as string[];
        }),
      ),
    ),
  );

  // Complementary lists come before related ones, whichever seed they belong to.
  const complementary = lists.filter((_, index) => index % 2 === 0).flat();
  const related = lists.filter((_, index) => index % 2 === 1).flat();

  return rankUpsell({
    inCart: [...cartHandles, ...exclude],
    recommended: [...complementary, ...related],
    catalogue,
  }).slice(0, MAX_UPSELL_ITEMS);
}
