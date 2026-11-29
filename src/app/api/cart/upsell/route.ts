import { NextResponse } from "next/server";

import { readCartCookie } from "@/server/cart/token";
import { clientIp, route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { getCart } from "@/server/services/cart";
import { getUpsell } from "@/server/services/upsell";

export const dynamic = "force-dynamic";

/** "Complete the set": suggestions for the signed cart's contents. Read-only; the add goes through the normal cart route. */
export const GET = route(async ({ request }) => {
  await enforceRateLimit(`cart:upsell:${clientIp(request)}`, 60, 60);
  const { cart } = await getCart(readCartCookie(request));
  const items = await getUpsell(cart?.lines.map((line) => line.slug) ?? []);
  return NextResponse.json({ data: { items } });
});
