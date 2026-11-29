import { NextResponse } from "next/server";

import { ACCEPTED_IMAGE_TYPES, MAX_NOTES_LENGTH, MAX_UPLOAD_BYTES } from "@/lib/plant-doctor";
import { AppError, badRequest } from "@/server/http/errors";
import { assertSameOrigin, clientIp, route } from "@/server/http/handler";
import { enforceRateLimit } from "@/server/ratelimit/enforce";
import { authenticate } from "@/server/services/auth";
import { previewCare } from "@/server/services/plant-care";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Works out what a plant needs from a photo (multipart `photo`) or a typed `name`, with its sources. Saves nothing:
 * the person reviews the schedule and confirms it with POST /api/care/plants.
 */
export const POST = route(async ({ request }) => {
  assertSameOrigin(request);
  const { userId } = await authenticate(request.headers.get("authorization"));
  await enforceRateLimit(`plant-doctor:ip-all:${clientIp(request)}`, 120, 3600);

  if (!request.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data"))
    throw badRequest("Send the request as multipart form data.", "unsupported_media_type");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 64 * 1024)
    throw new AppError(
      413,
      "payload_too_large",
      "That photo is too large. Please use a smaller one.",
    );

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw badRequest("We couldn't read the upload.", "invalid_form");
  }
  const photo = form.get("photo");
  const name = form.get("name");
  const notes = form.get("notes");
  if (name !== null && typeof name !== "string")
    throw badRequest("The name must be text.", "invalid_name");
  if (notes !== null && typeof notes !== "string")
    throw badRequest("Notes must be text.", "invalid_notes");
  if (typeof notes === "string" && notes.length > MAX_NOTES_LENGTH * 2)
    throw badRequest(`Keep your notes under ${MAX_NOTES_LENGTH} characters.`, "notes_too_long");

  let image: Uint8Array | undefined;
  if (photo !== null) {
    if (!(photo instanceof File) || photo.size === 0)
      throw badRequest("Add a photo of your plant.", "photo_required");
    if (photo.size > MAX_UPLOAD_BYTES)
      throw new AppError(
        413,
        "payload_too_large",
        "That photo is too large. Please use a smaller one.",
      );
    if (photo.type && !(ACCEPTED_IMAGE_TYPES as readonly string[]).includes(photo.type))
      throw new AppError(415, "unsupported_image", "Please upload a JPEG, PNG or WebP photo.");
    image = new Uint8Array(await photo.arrayBuffer());
  }

  const preview = await previewCare({
    userId,
    ip: clientIp(request),
    ...(image ? { image } : {}),
    name: typeof name === "string" ? name : null,
    notes: typeof notes === "string" ? notes : null,
  });
  return NextResponse.json({ data: preview });
});
