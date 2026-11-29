"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { setCartOpen } from "@/features/cart/cartSlice";
import { addToCart } from "@/features/cart/cartThunks";
import { formatPrice } from "@/lib/format";
import type { UpsellItem } from "@/lib/upsell";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

type Props = {
  main: UpsellItem;
  suggestions: UpsellItem[];
};

/** "Bought together": the plant plus the care items that suit it, added in one tap. Every item can be unticked. */
export default function BoughtTogether({ main, suggestions }: Props) {
  const dispatch = useAppDispatch();
  const busy = useAppSelector((state) => state.cart.busy);
  const [chosen, setChosen] = useState<Set<string>>(
    () => new Set([main.slug, ...suggestions.map((item) => item.slug)]),
  );
  const [state, setState] = useState<"idle" | "adding" | "failed">("idle");

  const items = [main, ...suggestions];
  const picked = items.filter((item) => chosen.has(item.slug));
  const total = picked.reduce((sum, item) => sum + item.price, 0);

  const toggle = (slug: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });

  const addAll = async () => {
    if (picked.length === 0 || busy) return;
    setState("adding");
    // The cart API takes one line per request; adding them in order keeps the cart consistent.
    for (const item of picked) {
      const added = await dispatch(addToCart({ variantId: item.variantId })).unwrap();
      if (!added) {
        setState("failed");
        return;
      }
    }
    setState("idle");
    dispatch(setCartOpen(true));
  };

  return (
    <section
      aria-labelledby="bought-together-heading"
      className="mx-auto max-w-7xl px-4 pb-4 sm:px-6 lg:px-8"
    >
      <div className="rounded-[2rem] bg-card p-6 shadow-sm ring-1 ring-border/60 sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-clay">
          Bought together
        </p>
        <h2
          id="bought-together-heading"
          className="mt-2 font-display text-3xl font-medium text-forest"
        >
          Complete the set
        </h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => {
            const on = chosen.has(item.slug);
            return (
              <li key={item.slug}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-2xl p-3 ring-1 transition-colors ${
                    on ? "bg-sage-light/50 ring-forest/40" : "bg-background ring-border/60"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => toggle(item.slug)}
                    className="peer sr-only"
                  />
                  <span
                    aria-hidden
                    className={`flex size-6 shrink-0 items-center justify-center rounded-full border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-forest ${
                      on ? "border-forest bg-forest text-cream" : "border-border bg-card"
                    }`}
                  >
                    {on ? <Check className="size-3.5" /> : null}
                  </span>
                  <Image
                    src={item.image}
                    alt=""
                    width={96}
                    height={120}
                    sizes="48px"
                    className="aspect-[4/5] w-12 rounded-md object-cover"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-forest">
                      {item.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {formatPrice(item.price)}
                      {item.slug === main.slug ? " · this plant" : ""}
                    </span>
                  </span>
                </label>
                {item.slug !== main.slug ? (
                  <Link
                    href={`/products/${item.slug}`}
                    className="mt-1 inline-block px-3 py-2 text-xs font-medium text-forest underline-offset-4 hover:text-clay hover:underline"
                  >
                    View {item.name}
                  </Link>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">
            Total for {picked.length} {picked.length === 1 ? "item" : "items"}{" "}
            <span className="font-display text-2xl font-medium text-forest">
              {formatPrice(total)}
            </span>
          </p>
          <button
            type="button"
            disabled={picked.length === 0 || busy || state === "adding"}
            onClick={() => void addAll()}
            className="flex h-12 items-center justify-center rounded-md bg-forest px-8 text-sm font-semibold text-cream transition-colors hover:bg-forest-deep disabled:opacity-50"
          >
            {state === "adding"
              ? "Adding…"
              : state === "failed"
                ? "Try again"
                : `Add ${picked.length} to cart`}
          </button>
        </div>
        {state === "failed" ? (
          <p role="alert" className="mt-3 text-sm text-clay">
            Something couldn&apos;t be added. Check your cart and try again.
          </p>
        ) : null}
      </div>
    </section>
  );
}
