"use client";

import { type RefObject, useEffect } from "react";

import { apiFetch } from "@/lib/api-client";
import { useAppSelector } from "@/store/hooks";

/** Items already reported in this tab, so scrolling back and forth never sends the same watch twice. */
const reported = new Set<string>();

/** How long, and how much of it, must be on screen before it counts as watched (a quick flick past does not). */
const DWELL_MS = 1200;
const VISIBLE = 0.6;

/**
 * Tells the server a Frame or Flick was watched once it has been mostly on screen for a moment, so the feed puts
 * watched items last and never serves a watched Flick again. Signed-in members only; failures are ignored (it is a
 * hint, never something the person needs to see).
 */
export function useWatched(target: RefObject<Element | null>, reelId: string): void {
  const signedIn = useAppSelector((state) => state.auth.status === "authenticated");
  useEffect(() => {
    const el = target.current;
    if (!el || !signedIn || reported.has(reelId)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (entry.intersectionRatio >= VISIBLE) {
          timer ??= setTimeout(() => {
            reported.add(reelId);
            observer.disconnect();
            void apiFetch(`/api/reels/${reelId}/view`, { method: "POST" }).catch(() => {
              reported.delete(reelId);
            });
          }, DWELL_MS);
        } else if (timer) {
          clearTimeout(timer);
          timer = undefined;
        }
      },
      { threshold: [0, VISIBLE, 1] },
    );
    observer.observe(el);
    return () => {
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [target, reelId, signedIn]);
}
