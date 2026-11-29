import { NextResponse } from "next/server";

import { assertSameOrigin, route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { apiSegment } from "@/server/reels/path";
import { authenticate } from "@/server/services/auth";
import { markStoryViewed } from "@/server/services/reels";

export const dynamic = "force-dynamic";

/** Records that the signed-in person watched a story. Idempotent. */
export const POST = route(async ({ request }) => {
  assertSameOrigin(request);
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`reels:view:${userId}`, 600, 60);
  await markStoryViewed(userId, apiSegment(request, 1));
  return new NextResponse(null, { status: 204 });
});
