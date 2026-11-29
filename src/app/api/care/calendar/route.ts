import { NextResponse } from "next/server";

import { route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { authenticate } from "@/server/services/auth";
import { careCalendar } from "@/server/services/plant-care";

export const dynamic = "force-dynamic";

/** The caller's watering and feeding reminders as an .ics calendar (repeating all-day events). */
export const GET = route(async ({ request }) => {
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`care:read:${userId}`, 30, 60);
  return new NextResponse(await careCalendar(userId), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="fernwood-plant-care.ics"',
    },
  });
});
