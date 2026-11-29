import { NextResponse } from "next/server";

import { clientIp, route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { authenticateOptional } from "@/server/services/auth";
import { listStories } from "@/server/services/reels";

export const dynamic = "force-dynamic";

/** The story tray: live stories grouped by author. Public like the feed; "viewed" flags need an account. */
export const GET = route(async ({ request }) => {
  const userId = await authenticateOptional(request.headers.get("authorization"));
  await enforceRateLimit(`reels:read:${userId ?? clientIp(request)}`, 240, 60);
  return NextResponse.json({ data: { groups: await listStories(userId) } });
});
