"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

type Props = {
  /** Width and height in pixels. */
  size?: number;
  /** Spoken to screen readers, and shown under the animation when `showLabel` is set. */
  label?: string;
  showLabel?: boolean;
  className?: string;
};

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const subscribe = (onChange: () => void) => {
  const media = window.matchMedia(MOTION_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
};
/** The frame where the whole sprout is grown, shown still when the visitor prefers reduced motion. */
const STILL_FRAME = 75;

/**
 * Fernwood's loader: a small sprout that grows, sways and starts again (a Lottie animation drawn for the brand).
 * The animation player loads only when a loader is actually shown, so pages that never wait pay nothing. With
 * reduced motion it shows the grown sprout without moving.
 */
export default function Loader({
  size = 120,
  label = "Loading",
  showLabel = false,
  className = "",
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(MOTION_QUERY).matches,
    () => false,
  );

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => void) | undefined;
    (async () => {
      const [{ default: lottie }, response] = await Promise.all([
        // The "light" build has no expression engine, so it needs no `eval` (the site's CSP forbids it).
        import("lottie-web/build/player/lottie_light"),
        fetch("/lottie/sprout.json"),
      ]);
      const animationData: unknown = await response.json();
      if (cancelled || !box.current) return;
      const animation = lottie.loadAnimation({
        container: box.current,
        renderer: "svg",
        loop: !reduced,
        autoplay: !reduced,
        animationData,
      });
      if (reduced) animation.goToAndStop(STILL_FRAME, true);
      destroy = () => animation.destroy();
    })().catch(() => undefined);
    return () => {
      cancelled = true;
      destroy?.();
    };
  }, [reduced]);

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center ${className}`}
    >
      <div ref={box} aria-hidden style={{ width: size, height: size }} />
      {showLabel ? (
        <p className="-mt-2 text-sm font-medium text-forest" aria-hidden>
          {label}
        </p>
      ) : null}
      <span className="sr-only">{label}</span>
    </div>
  );
}
