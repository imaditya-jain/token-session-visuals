"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import ShopThis from "@/components/pulse/ShopThis";
import { useReelRead } from "@/components/pulse/useReelRead";
import { apiFetch } from "@/lib/api-client";
import { COMMUNITY } from "@/lib/community-names";
import type { StoryGroupDto } from "@/lib/reels";

/** Photos stay this long. Videos play to their end. */
const PHOTO_MS = 5_000;
/** A press shorter than this is a tap (go to the next or previous); longer is a hold (pause). */
const TAP_MS = 220;

/** First story the person has not watched yet, so reopening a group resumes where they left off. */
const startIndex = (group: StoryGroupDto) => {
  const unseen = group.items.findIndex((item) => !item.viewed);
  return unseen < 0 ? 0 : unseen;
};

/**
 * Full-screen viewer: one author's stories after another, then the next author. Tap the right side for the next,
 * the left for the previous, hold to pause, Escape to close. Tagged plants stay on screen so every story can sell.
 */
export default function StoryViewer({
  groups,
  start,
  onClose,
  onViewed,
}: {
  groups: StoryGroupDto[];
  start: number;
  onClose: () => void;
  onViewed: (reelId: string) => void;
}) {
  const { signedIn } = useReelRead();
  const [g, setG] = useState(start);
  const [i, setI] = useState(() => startIndex(groups[start] as StoryGroupDto));
  const [progress, setProgressState] = useState(0);
  const progressRef = useRef(0);
  const nextRef = useRef<() => void>(() => undefined);
  const setProgress = useCallback((value: number) => {
    progressRef.current = value;
    setProgressState(value);
  }, []);
  const [held, setHeld] = useState(false);
  const [shopping, setShopping] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const pressedAt = useRef(0);
  const panel = useRef<HTMLDivElement>(null);
  const group = groups[g] as StoryGroupDto;
  const item = group.items[i];
  const paused = held || shopping;

  const next = useCallback(() => {
    setProgress(0);
    if (i < group.items.length - 1) setI(i + 1);
    else if (g < groups.length - 1) {
      setG(g + 1);
      setI(startIndex(groups[g + 1] as StoryGroupDto));
    } else onClose();
  }, [g, i, group.items.length, groups, onClose, setProgress]);

  const previous = useCallback(() => {
    setProgress(0);
    if (i > 0) setI(i - 1);
    else if (g > 0) {
      setG(g - 1);
      setI(0);
    }
  }, [g, i, setProgress]);

  useEffect(() => {
    nextRef.current = next;
  }, [next]);

  // Remember that this story was watched (members only) so the tray ring turns grey afterwards.
  const itemId = item?.id;
  useEffect(() => {
    if (!itemId) return;
    onViewed(itemId);
    if (signedIn)
      void apiFetch(`/api/reels/${itemId}/view`, { method: "POST" }).catch(() => undefined);
  }, [itemId, signedIn, onViewed]);

  // Photos advance on a timer; it stops while the person holds the screen or looks at the products.
  useEffect(() => {
    if (!item || item.kind !== "image" || paused) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const step = now - last;
      last = now;
      const value = Math.min(1, progressRef.current + step / PHOTO_MS);
      setProgress(value);
      if (value >= 1) nextRef.current();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [item, paused, setProgress]);

  useEffect(() => {
    const el = video.current;
    if (!el) return;
    if (paused) el.pause();
    else void el.play().catch(() => undefined);
  }, [paused, item]);

  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") previous();
      else if (event.key === " " && event.target === panel.current) {
        event.preventDefault();
        setHeld((value) => !value);
      }
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose, next, previous]);

  if (!item) return null;

  const press = () => {
    pressedAt.current = performance.now();
    setHeld(true);
  };
  const release = (action: () => void) => {
    setHeld(false);
    if (performance.now() - pressedAt.current < TAP_MS) action();
  };

  return (
    <div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-label={`${group.mine ? "Your" : `${group.author}'s`} ${COMMUNITY.story.many}`}
      tabIndex={-1}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/95 outline-none"
    >
      <div className="relative h-full max-h-[100svh] w-full max-w-[460px] overflow-hidden bg-black sm:my-4 sm:h-[calc(100svh-2rem)] sm:rounded-3xl">
        {item.kind === "video" ? (
          <video
            ref={video}
            key={item.id}
            src={item.mediaUrl}
            autoPlay
            muted
            playsInline
            onTimeUpdate={(event) => {
              const el = event.currentTarget;
              if (el.duration) setProgress(el.currentTime / el.duration);
            }}
            onEnded={next}
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- community pictures come from our storage, not the Shopify image loader
          <img
            key={item.id}
            src={item.mediaUrl}
            alt={item.caption || `${COMMUNITY.story.one} by ${group.author}`}
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/60 to-transparent"
        />
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent"
        />

        <div
          className="absolute inset-x-3 top-3 flex gap-1"
          role="progressbar"
          aria-label={`${COMMUNITY.story.one} ${i + 1} of ${group.items.length}`}
          aria-valuemin={0}
          aria-valuemax={group.items.length}
          aria-valuenow={i + 1}
        >
          {group.items.map((entry, index) => (
            <span key={entry.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
              <span
                className="block h-full bg-white"
                style={{ width: `${index < i ? 100 : index === i ? progress * 100 : 0}%` }}
              />
            </span>
          ))}
        </div>

        <div className="absolute inset-x-3 top-6 flex items-center justify-between text-cream">
          <p className="text-sm font-semibold drop-shadow">{group.mine ? "You" : group.author}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-11 items-center justify-center rounded-full bg-black/35 hover:bg-black/55"
          >
            <X className="size-5" aria-hidden />
          </button>
        </div>

        <button
          type="button"
          aria-label={`Previous ${COMMUNITY.story.one}`}
          onPointerDown={press}
          onPointerUp={() => release(previous)}
          onPointerLeave={() => setHeld(false)}
          className="absolute inset-y-24 left-0 w-1/3"
        />
        <button
          type="button"
          aria-label={`Next ${COMMUNITY.story.one}`}
          onPointerDown={press}
          onPointerUp={() => release(next)}
          onPointerLeave={() => setHeld(false)}
          className="absolute inset-y-24 right-0 w-2/3"
        />

        <div
          className="absolute inset-x-3 bottom-3 space-y-3 text-cream"
          onPointerEnter={() => setShopping(true)}
          onPointerLeave={() => setShopping(false)}
          onFocusCapture={() => setShopping(true)}
          onBlurCapture={() => setShopping(false)}
        >
          {item.caption ? (
            <p className="text-sm leading-relaxed drop-shadow">{item.caption}</p>
          ) : null}
          <ShopThis products={item.products} dark onInteract={onClose} />
        </div>
      </div>
    </div>
  );
}
