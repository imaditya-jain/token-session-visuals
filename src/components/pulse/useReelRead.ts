"use client";

import { useCallback } from "react";

import { apiFetch, publicJson } from "@/lib/api-client";
import { useAppSelector } from "@/store/hooks";

/** Reads work for guests and members alike; a member's request also carries their token so "liked" and "saved" are right. */
export function useReelRead() {
  const status = useAppSelector((state) => state.auth.status);
  const read = useCallback(
    <T>(path: string) =>
      status === "authenticated" ? apiFetch<T>(path) : publicJson<T>(path, "GET"),
    [status],
  );
  return { read, ready: status !== "unknown", signedIn: status === "authenticated" };
}
