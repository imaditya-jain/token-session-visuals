/** Cart limits shared by the API and the UI. Shopify enforces stock; this stops absurd quantities. */
export const MAX_LINE_QUANTITY = 10;
export const MAX_CART_LINES = 50;

export type CartLine = {
  id: string;
  quantity: number;
  name: string;
  slug: string;
  image: string;
  /** Exact decimal strings (never float arithmetic). */
  unitPrice: string;
  lineTotal: string;
  variantTitle: string;
};

export type Cart = {
  lines: CartLine[];
  totalQuantity: number;
  subtotal: { amount: string; currency: string };
  checkoutUrl: string;
  /** True when the cart carries a buyer email (it is linked to an account). The address itself never leaves the server. */
  identified: boolean;
};

/** Whole cents from a Shopify decimal string ("49.0", "12.5", "7"), without float arithmetic. Null if malformed. */
export function toCents(amount: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2})\d*)?$/.exec(amount.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

/**
 * Progress towards free shipping: how far the subtotal is from the threshold (in whole currency units, e.g. 70) and
 * how full the bar is (0..1). Null when the amount can't be read.
 */
export function freeShippingProgress(
  subtotal: string,
  threshold: number,
): { remainingCents: number; ratio: number } | null {
  const cents = toCents(subtotal);
  if (cents === null || threshold <= 0) return null;
  const target = threshold * 100;
  return { remainingCents: Math.max(0, target - cents), ratio: Math.min(1, cents / target) };
}
