"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

import ProductBuyButton from "@/components/storefront/ProductBuyButton";

/**
 * Bar pinned to the bottom of the product page: photo, name, price and Add to cart. It appears once the
 * main buy area (`targetId`) has scrolled above the screen and hides again while the footer is in view, so it never
 * covers the page's own controls or the legal links. Gifts need their delivery form, so their button scrolls back to
 * it instead of adding straight away.
 */
export default function StickyBuyBar({
  targetId,
  name,
  price,
  image,
  variantId,
  inStock,
  gift,
}: {
  targetId: string;
  name: string;
  price: string;
  image: string;
  variantId: string | undefined;
  inStock: boolean;
  gift: boolean;
}) {
  const [pastBuyArea, setPastBuyArea] = useState(false);
  const [footerInView, setFooterInView] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    const footer = document.querySelector("footer");
    if (!target) return;
    let frame = 0;
    // Worked out from the scroll position itself, so it is correct the moment the page stops moving.
    const update = () => {
      frame = 0;
      setPastBuyArea(target.getBoundingClientRect().bottom < 0);
      setFooterInView(footer ? footer.getBoundingClientRect().top < window.innerHeight : false);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [targetId]);

  if (!pastBuyArea || footerInView) return null;

  const backToForm = () => {
    const target = document.getElementById(targetId);
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    target
      ?.querySelector<HTMLElement>("input, select, textarea, button")
      ?.focus({ preventScroll: true });
  };

  return (
    <div
      role="region"
      aria-label={`Buy ${name}`}
      className="animate-rise fixed inset-x-0 bottom-0 z-40 border-t border-border bg-cream/95 px-4 pt-3 shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.3)] backdrop-blur pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <div className="mx-auto flex max-w-7xl items-center gap-3 sm:px-2 lg:px-4">
        {image ? (
          <Image
            src={image}
            alt=""
            width={88}
            height={110}
            sizes="44px"
            className="aspect-[4/5] w-11 shrink-0 rounded-md bg-sand object-cover"
          />
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-base leading-tight text-forest">{name}</p>
          <p className="text-sm font-semibold text-forest-deep">{price}</p>
        </div>
        <div className="w-40 shrink-0">
          {gift ? (
            <button
              type="button"
              onClick={backToForm}
              className="flex h-11 w-full items-center justify-center rounded-full bg-forest px-4 text-xs font-semibold uppercase tracking-wider text-cream transition-colors hover:bg-forest-deep"
            >
              Gift options
            </button>
          ) : (
            <ProductBuyButton name={name} variantId={variantId} inStock={inStock} compact />
          )}
        </div>
      </div>
    </div>
  );
}
