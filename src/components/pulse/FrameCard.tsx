"use client";

import { Heart, MessageCircle } from "lucide-react";
import { useRef } from "react";

import SaveButton from "@/components/pulse/SaveButton";
import ShopThis from "@/components/pulse/ShopThis";
import { useReelActions } from "@/components/pulse/useReelActions";
import { useWatched } from "@/components/pulse/useWatched";
import { COMMUNITY } from "@/lib/community-names";
import { REEL_TOPIC_LABELS, type ReelDto } from "@/lib/reels";

/** One photo post in the feed: the picture, like / comment / save, the caption and the plants it features. */
export default function FrameCard({
  reel,
  onOpen,
}: {
  reel: ReelDto;
  onOpen: (reel: ReelDto) => void;
}) {
  const { liked, likes, saved, toggleLike, toggleSave, error } = useReelActions(reel);
  const article = useRef<HTMLElement>(null);
  useWatched(article, reel.id);
  return (
    <article
      ref={article}
      className="overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-border/60"
    >
      <header className="flex items-center gap-3 p-4">
        <span className="flex size-10 items-center justify-center rounded-full bg-sage-light font-display text-lg text-forest">
          {reel.author.charAt(0)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-forest">{reel.author}</p>
          <p className="text-xs text-muted-foreground">{REEL_TOPIC_LABELS[reel.topic]}</p>
        </div>
      </header>
      <button
        type="button"
        onClick={() => onOpen(reel)}
        aria-label={`Open ${COMMUNITY.post.one} by ${reel.author}${reel.caption ? `: ${reel.caption}` : ""}`}
        className="block w-full bg-muted"
        style={{ aspectRatio: Math.min(1.25, Math.max(0.6, reel.aspectRatio)) }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- community pictures come from our storage, not the Shopify image loader */}
        <img src={reel.mediaUrl} alt="" loading="lazy" className="size-full object-cover" />
      </button>
      <div className="flex items-center gap-1 px-2 pt-2">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={liked ? "Unlike" : "Like"}
          onClick={() => void toggleLike()}
          className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm text-forest hover:bg-sage-light"
        >
          <Heart className={`size-5 ${liked ? "fill-clay text-clay" : ""}`} aria-hidden />
          {likes}
        </button>
        <button
          type="button"
          onClick={() => onOpen(reel)}
          aria-label={`Comments (${reel.comments})`}
          className="flex h-11 items-center gap-1.5 rounded-full px-3 text-sm text-forest hover:bg-sage-light"
        >
          <MessageCircle className="size-5" aria-hidden />
          {reel.comments}
        </button>
        <span className="flex-1" />
        <SaveButton saved={saved} onToggle={() => void toggleSave()} />
      </div>
      {reel.caption ? (
        <p className="whitespace-pre-wrap break-words px-4 pt-1 text-sm">{reel.caption}</p>
      ) : null}
      {error ? (
        <p role="alert" className="px-4 pt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="p-4">
        <ShopThis products={reel.products} />
      </div>
    </article>
  );
}
