import { NextResponse } from "next/server";

import { assertSameOrigin, route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { apiSegment } from "@/server/reels/path";
import { authenticate } from "@/server/services/auth";
import { setSave } from "@/server/services/reels";

export const dynamic = "force-dynamic";

const handle = (saved: boolean) =>
  route(async ({ request }) => {
    assertSameOrigin(request);
    const { userId } = await authenticate(request.headers.get("authorization"));
    await enforceRateLimit(`reels:save:${userId}`, 120, 60);
    return NextResponse.json({ data: await setSave(userId, apiSegment(request, 1), saved) });
  });

/** Saves a post or reel to the person's collection. */
export const POST = handle(true);
/** Removes it again. Removing one that isn't saved is not an error. */
export const DELETE = handle(false);
