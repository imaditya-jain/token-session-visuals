import { NextResponse } from "next/server";

import { updateCarePlantSchema } from "@/lib/plant-care";
import { assertSameOrigin, readJson, route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { authenticate } from "@/server/services/auth";
import { deletePlant, updatePlant } from "@/server/services/plant-care";

export const dynamic = "force-dynamic";

const idOf = (pathname: string) => pathname.split("/").pop() ?? "";

/** Marks a plant watered or fed, renames it or changes its intervals. Someone else's id is a plain 404. */
export const PATCH = route(async ({ request }) => {
  assertSameOrigin(request);
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`care:write:${userId}`, 300, 3600);
  const change = await readJson(request, updateCarePlantSchema);
  return NextResponse.json({
    data: await updatePlant(userId, idOf(request.nextUrl.pathname), change),
  });
});

/** Removes a plant. Removing one that is already gone is not an error. */
export const DELETE = route(async ({ request }) => {
  assertSameOrigin(request);
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`care:write:${userId}`, 300, 3600);
  await deletePlant(userId, idOf(request.nextUrl.pathname));
  return new NextResponse(null, { status: 204 });
});
