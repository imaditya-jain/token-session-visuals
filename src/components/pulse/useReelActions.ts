"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useState } from "react";

import { useReelRead } from "@/components/pulse/useReelRead";
import { apiFetch } from "@/lib/api-client";
import type { ReelDto } from "@/lib/reels";

/**
 * Like and save for one piece of content, applied at once and undone if the server refuses. A visitor who is not
 * signed in is taken to sign in and brought back to this page.
 */
export function useReelActions(reel: Pick<ReelDto, "id" | "liked" | "likes" | "saved">) {
  const { signedIn } = useReelRead();
  const router = useRouter();
  const pathname = usePathname();
  const [liked, setLiked] = useState(reel.liked);
  const [likes, setLikes] = useState(reel.likes);
  const [saved, setSaved] = useState(reel.saved);
  const [error, setError] = useState<string | null>(null);

  const needSignIn = useCallback(() => {
    router.push(`/login?next=${encodeURIComponent(pathname)}`);
  }, [router, pathname]);

  const toggleLike = useCallback(async () => {
    if (!signedIn) return needSignIn();
    const next = !liked;
    setLiked(next);
    setLikes((n) => Math.max(0, n + (next ? 1 : -1)));
    try {
      const result = await apiFetch<{ liked: boolean; likes: number }>(
        `/api/reels/${reel.id}/like`,
        { method: next ? "POST" : "DELETE" },
      );
      setLiked(result.liked);
      setLikes(result.likes);
    } catch {
      setLiked(!next);
      setLikes((n) => Math.max(0, n + (next ? -1 : 1)));
      setError("Couldn't update your like. Please try again.");
    }
  }, [signedIn, liked, reel.id, needSignIn]);

  const toggleSave = useCallback(async () => {
    if (!signedIn) return needSignIn();
    const next = !saved;
    setSaved(next);
    try {
      await apiFetch(`/api/reels/${reel.id}/save`, { method: next ? "POST" : "DELETE" });
    } catch {
      setSaved(!next);
      setError("Couldn't update your Vault. Please try again.");
    }
  }, [signedIn, saved, reel.id, needSignIn]);

  return { liked, likes, saved, toggleLike, toggleSave, error, signedIn };
}
