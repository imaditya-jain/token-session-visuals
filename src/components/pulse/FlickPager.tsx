"use client";

import { Heart, MessageCircle, ShoppingBag, Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import SaveButton from "@/components/pulse/SaveButton";
import ShopThis from "@/components/pulse/ShopThis";
import { useReelActions } from "@/components/pulse/useReelActions";
import { useWatched } from "@/components/pulse/useWatched";
import { COMMUNITY } from "@/lib/community-names";
import type { ReelDto } from "@/lib/reels";

function hoursLeft(expiresAt: string | null): string | null {
  if (!expiresAt) return null;
  const hours = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 3_600_000);
  return hours > 0 ? `Gone in ${hours}h` : null;
}

function Flick({
  reel,
  muted,
  onToggleMute,
  onOpen,
  onNear,
}: {
  reel: ReelDto;
  muted: boolean;
  onToggleMute: () => void;
  onOpen: (reel: ReelDto) => void;
  onNear: () => void;
}) {
  const { liked, likes, saved, toggleLike, toggleSave } = useReelActions(reel);
  const section = useRef<HTMLElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [shop, setShop] = useState(false);
  const [left] = useState(() => hoursLeft(reel.expiresAt));
  useWatched(section, reel.id);

  // Plays only while mostly on screen, so a fast scroll never plays several videos at once.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.intersectionRatio >= 0.6) {
          void video.current?.play().catch(() => undefined);
          onNear();
        } else video.current?.pause();
      },
      { threshold: [0, 0.6, 1] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onNear]);

  return (
    <section
      ref={section}
      aria-label={`${COMMUNITY.reel.one} by ${reel.author}`}
      className="relative h-full snap-start overflow-hidden bg-black"
    >
      <video
        ref={video}
        src={reel.mediaUrl}
        muted={muted}
        loop
        playsInline
        preload="metadata"
        className="absolute inset-0 size-full object-cover"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/80 to-transparent"
      />

      <div className="absolute right-2 top-1/2 flex -translate-y-1/2 flex-col items-center gap-1 text-cream">
        <button
          type="button"
          aria-pressed={liked}
          aria-label={liked ? "Unlike" : "Like"}
          onClick={() => void toggleLike()}
          className="flex size-12 flex-col items-center justify-center rounded-full hover:bg-white/15"
        >
          <Heart className={`size-6 ${liked ? "fill-clay text-clay" : ""}`} aria-hidden />
          <span className="text-[11px]">{likes}</span>
        </button>
        <button
          type="button"
          aria-label={`Comments (${reel.comments})`}
          onClick={() => onOpen(reel)}
          className="flex size-12 flex-col items-center justify-center rounded-full hover:bg-white/15"
        >
          <MessageCircle className="size-6" aria-hidden />
          <span className="text-[11px]">{reel.comments}</span>
        </button>
        <SaveButton dark saved={saved} onToggle={() => void toggleSave()} />
        {reel.products.length > 0 ? (
          <button
            type="button"
            aria-expanded={shop}
            aria-label={`Shop this (${reel.products.length})`}
            onClick={() => setShop((value) => !value)}
            className="flex size-12 items-center justify-center rounded-full bg-clay text-cream shadow-lg"
          >
            <ShoppingBag className="size-5" aria-hidden />
          </button>
        ) : null}
        <button
          type="button"
          aria-pressed={!muted}
          aria-label={muted ? "Turn sound on" : "Turn sound off"}
          onClick={onToggleMute}
          className="flex size-11 items-center justify-center rounded-full hover:bg-white/15"
        >
          {muted ? (
            <VolumeX className="size-5" aria-hidden />
          ) : (
            <Volume2 className="size-5" aria-hidden />
          )}
        </button>
      </div>

      <div className="absolute inset-x-3 bottom-3 space-y-3 pr-14 text-cream">
        <p className="text-sm font-semibold drop-shadow">
          {reel.author}
          {left ? <span className="ml-2 text-xs font-normal opacity-75">{left}</span> : null}
        </p>
        {reel.caption ? (
          <p className="text-sm leading-relaxed drop-shadow">{reel.caption}</p>
        ) : null}
        {shop ? <ShopThis products={reel.products} dark /> : null}
      </div>
    </section>
  );
}

/** Full-height vertical pager: swipe or scroll to the next video. Sound starts off, as browsers require. */
export default function FlickPager({
  reels,
  onOpen,
  onNearEnd,
}: {
  reels: ReelDto[];
  onOpen: (reel: ReelDto) => void;
  onNearEnd: () => void;
}) {
  const [muted, setMuted] = useState(true);
  return (
    <ul
      aria-label={COMMUNITY.reel.many}
      tabIndex={0}
      className="mx-auto h-[calc(100svh-11rem)] min-h-[28rem] w-full max-w-[420px] snap-y snap-mandatory overflow-y-auto rounded-3xl bg-black shadow-xl [scrollbar-width:none]"
    >
      {reels.map((reel, index) => (
        <li key={reel.id} className="h-full snap-start">
          <Flick
            reel={reel}
            muted={muted}
            onToggleMute={() => setMuted((value) => !value)}
            onOpen={onOpen}
            onNear={index >= reels.length - 3 ? onNearEnd : () => undefined}
          />
        </li>
      ))}
    </ul>
  );
}
