import type { Product } from "@/lib/types";

/** Most items the cart suggests. More would crowd the checkout button. */
export const MAX_UPSELL_ITEMS = 3;

/** Products that help a plant thrive (pots, soil, feed, tools). They sell best next to a plant. */
const CARE_PRODUCT =
  /pot|planter|tool|soil|mix|spray|soap|neem|feed|fertili|water|prun|scissor|saucer|care|mist/i;

export type UpsellItem = {
  slug: string;
  name: string;
  image: string;
  /** Display amount in the shop currency. */
  price: number;
  variantId: string;
};

const isCare = (product: Product) => CARE_PRODUCT.test(`${product.category} ${product.name}`);

type RankInput = {
  /** Handles already in the cart. Never suggested again. */
  inCart: readonly string[];
  /** Handles Shopify's merchant-curated "complementary" picks, best first. */
  complementary: readonly string[];
  /** Handles Shopify's automatic "related" picks (usually more plants), best first. */
  related: readonly string[];
  /** The live catalogue, used to resolve handles and to find care products. */
  catalogue: readonly Product[];
};

/**
 * Picks what to suggest next to the cart: only products that are in stock, can be put in a cart and are not there
 * already. Order of preference: the merchant's own complementary picks, then care products (pots, soil, feed), which
 * are the natural add-on to a plant, and only then Shopify's related picks (more plants, which compete with what is
 * already in the cart).
 */
export function rankUpsell({ inCart, complementary, related, catalogue }: RankInput): UpsellItem[] {
  const bySlug = new Map(catalogue.map((product) => [product.slug, product]));
  const taken = new Set(inCart);
  const picked: Product[] = [];

  const consider = (product: Product | undefined) => {
    if (!product || taken.has(product.slug)) return;
    if (!product.inStock || !product.variantId) return;
    taken.add(product.slug);
    picked.push(product);
  };

  for (const handle of complementary) consider(bySlug.get(handle));
  for (const product of catalogue) if (isCare(product)) consider(product);
  for (const handle of related) consider(bySlug.get(handle));

  return picked.slice(0, MAX_UPSELL_ITEMS).map((product) => ({
    slug: product.slug,
    name: product.name,
    image: product.image,
    price: product.price,
    variantId: product.variantId as string,
  }));
}
