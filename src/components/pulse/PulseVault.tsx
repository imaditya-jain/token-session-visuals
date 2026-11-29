"use client";

import Link from "next/link";
import { useState } from "react";

import ReelDialog from "@/components/pulse/ReelDialog";
import { usePagedReels } from "@/components/pulse/usePagedReels";
import { useReelRead } from "@/components/pulse/useReelRead";
import { Button } from "@/components/ui/button";
import { COMMUNITY, FORMAT_LABEL } from "@/lib/community-names";
import type { ReelDto } from "@/lib/reels";
import { useAppSelector } from "@/store/hooks";

/** The posts and videos a member saved, ready to open and buy from. Signed-out visitors are asked to sign in. */
export default function PulseVault() {
  const status = useAppSelector((state) => state.auth.status);
  const { ready } = useReelRead();
  const { items, state, hasMore, more } = usePagedReels(
    "/api/reels/saved",
    status === "authenticated",
  );
  const [open, setOpen] = useState<ReelDto | null>(null);

  if (!ready || status === "unknown")
    return <div aria-busy="true" className="h-48 animate-pulse rounded-2xl bg-muted" />;
  if (status !== "authenticated") {
    return (
      <div className="rounded-3xl bg-sage-light/50 p-8 text-center">
        <p className="font-display text-2xl text-forest">Your {COMMUNITY.saved}</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          Save the posts you love and the plants in them wait here until you are ready to buy.
        </p>
        <Link
          href="/login?next=/pulse%3Ftab%3Dvault"
          className="mt-5 inline-flex min-h-12 items-center rounded-full bg-forest px-8 text-sm font-semibold text-cream hover:bg-forest-deep"
        >
          Sign in
        </Link>
      </div>
    );
  }
  if (state === "off")
    return (
      <p role="status" className="text-center text-muted-foreground">
        {COMMUNITY.section} is almost here. Check back soon.
      </p>
    );
  if (state === "error")
    return (
      <p role="alert" className="text-center text-muted-foreground">
        We couldn&apos;t load your {COMMUNITY.saved}. Please try again.
      </p>
    );
  if (state === "loading")
    return (
      <div aria-hidden className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="aspect-[3/4] animate-pulse rounded-2xl bg-muted" />
        ))}
      </div>
    );
  if (items.length === 0)
    return (
      <div className="rounded-3xl bg-sage-light/50 p-8 text-center">
        <p className="font-display text-2xl text-forest">Nothing saved yet</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Tap the bookmark on any post to keep it here.
        </p>
      </div>
    );

  return (
    <div>
      <h2 className="sr-only">Saved in your {COMMUNITY.saved}</h2>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {items.map((reel) => (
          <li key={reel.id}>
            <button
              type="button"
              onClick={() => setOpen(reel)}
              aria-label={`Open ${FORMAT_LABEL[reel.format]} by ${reel.author}${reel.caption ? `: ${reel.caption}` : ""}`}
              className="group relative block aspect-[3/4] w-full overflow-hidden rounded-2xl bg-muted text-left"
            >
              {reel.kind === "video" ? (
                <video
                  src={reel.mediaUrl}
                  muted
                  playsInline
                  preload="metadata"
                  className="size-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- community pictures come from our storage, not the Shopify image loader
                <img src={reel.mediaUrl} alt="" loading="lazy" className="size-full object-cover" />
              )}
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-forest-deep/80 to-transparent p-3 text-xs text-cream">
                <span className="block font-medium">{reel.author}</span>
                <span className="opacity-80">
                  {FORMAT_LABEL[reel.format]}
                  {reel.products.length > 0 ? ` · ${reel.products.length} to shop` : ""}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hasMore ? (
        <div className="mt-8 text-center">
          <Button variant="outline" className="h-11" onClick={more}>
            Load more
          </Button>
        </div>
      ) : null}
      {open ? <ReelDialog reel={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
