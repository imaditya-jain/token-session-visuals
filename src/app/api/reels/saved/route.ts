import { NextResponse } from "next/server";
import { z } from "zod";

import { route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { authenticate } from "@/server/services/auth";
import { listSaved } from "@/server/services/reels";

export const dynamic = "force-dynamic";

const querySchema = z.object({ cursor: z.string().max(40).optional() });

/** The caller's saved posts and reels (still-live ones only), newest save first. */
export const GET = route(async ({ request }) => {
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`reels:read:${userId}`, 240, 60);
  const { cursor } = querySchema.parse(Object.fromEntries(request.nextUrl.searchParams));
  return NextResponse.json({ data: await listSaved(userId, cursor) });
});
