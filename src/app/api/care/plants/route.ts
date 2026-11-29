import { NextResponse } from "next/server";

import { createCarePlantSchema } from "@/lib/plant-care";
import { assertSameOrigin, readJson, route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { authenticate } from "@/server/services/auth";
import { createPlant, listPlants } from "@/server/services/plant-care";

export const dynamic = "force-dynamic";

/** The caller's plants with their next watering and feeding dates. Only their own. */
export const GET = route(async ({ request }) => {
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`care:read:${userId}`, 120, 60);
  return NextResponse.json({ data: { items: await listPlants(userId) } });
});

/** Saves a reviewed care plan. */
export const POST = route(async ({ request }) => {
  assertSameOrigin(request);
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`care:write:${userId}`, 60, 3600);
  const input = await readJson(request, createCarePlantSchema);
  return NextResponse.json({ data: await createPlant(userId, input) }, { status: 201 });
});
