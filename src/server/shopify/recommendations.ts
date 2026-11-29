import "server-only";

import { z } from "zod";

import { storefrontQuery } from "@/server/shopify/client";

const RECOMMENDATIONS_QUERY = /* GraphQL */ `
  query ProductRecommendations($handle: String!, $intent: ProductRecommendationIntent!) {
    productRecommendations(productHandle: $handle, intent: $intent) {
      handle
    }
  }
`;

const response = z.object({
  productRecommendations: z.array(z.object({ handle: z.string() })).nullable(),
});

export type RecommendationIntent = "COMPLEMENTARY" | "RELATED";

/**
 * Handles Shopify recommends alongside a product, best first. Only handles are read: price, stock and the
 * cart variant come from the catalogue facade so there is one mapping of a product. Shared cache, because
 * recommendations are identical for every visitor.
 */
export async function recommendedHandles(
  handle: string,
  intent: RecommendationIntent,
): Promise<string[]> {
  const data = response.parse(
    await storefrontQuery(
      RECOMMENDATIONS_QUERY,
      { handle, intent },
      { tags: ["catalog", `product:${handle}`], revalidate: 3600 },
    ),
  );
  return (data.productRecommendations ?? []).map((product) => product.handle);
}
