"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { useReelRead } from "@/components/pulse/useReelRead";
import { ApiError } from "@/lib/api-client";
import type { ReelDto } from "@/lib/reels";

type Page = { reels: ReelDto[]; nextCursor: string | null };
export type PagedState = "loading" | "ready" | "error" | "off";

/** A cursor-paged list from one of the reel endpoints. Reloads when the address, or the sign-in state, changes. */
export function usePagedReels(path: string, enabled = true) {
  const { read, ready } = useReelRead();
  const [items, setItems] = useState<ReelDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [state, setState] = useState<PagedState>("loading");
  const seq = useRef(0);
  const busy = useRef(false);

  const load = useCallback(
    async (after?: string) => {
      const mine = ++seq.current;
      busy.current = true;
      const joiner = path.includes("?") ? "&" : "?";
      try {
        const page = await read<Page>(
          after ? `${path}${joiner}cursor=${encodeURIComponent(after)}` : path,
        );
        if (mine !== seq.current) return;
        setItems((current) => (after ? [...current, ...page.reels] : page.reels));
        setCursor(page.nextCursor);
        setState("ready");
      } catch (error) {
        if (mine !== seq.current) return;
        setState(
          error instanceof ApiError && error.code === "reels_not_configured" ? "off" : "error",
        );
      } finally {
        if (mine === seq.current) busy.current = false;
      }
    },
    [read, path],
  );

  useEffect(() => {
    if (!ready || !enabled) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reload whenever the filter or the sign-in state changes
    setState("loading");
    void load();
  }, [load, ready, enabled]);

  const more = useCallback(() => {
    if (cursor && !busy.current) void load(cursor);
  }, [cursor, load]);

  return { items, state, hasMore: cursor !== null, more };
}
