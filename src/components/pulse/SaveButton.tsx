"use client";

import { Bookmark } from "lucide-react";

import { COMMUNITY } from "@/lib/community-names";

/** Puts a post in the Vault so the visitor can come back to it (and to what it sells) later. */
export default function SaveButton({
  saved,
  onToggle,
  dark = false,
}: {
  saved: boolean;
  onToggle: () => void;
  dark?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove from your ${COMMUNITY.saved}` : `Save to your ${COMMUNITY.saved}`}
      onClick={onToggle}
      className={`flex size-11 items-center justify-center rounded-full transition-colors ${
        dark ? "text-cream hover:bg-white/15" : "text-forest hover:bg-sage-light"
      }`}
    >
      <Bookmark className={`size-5 ${saved ? "fill-current" : ""}`} aria-hidden />
    </button>
  );
}
