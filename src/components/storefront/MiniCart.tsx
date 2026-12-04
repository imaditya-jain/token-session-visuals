"use client";

import { Lock, Minus, Plus, ShoppingBag, Sprout, Truck } from "lucide-react";
import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { store } from "@/data/store-info";
import { setCartOpen } from "@/features/cart/cartSlice";
import { addToCart, loadUpsell, removeCartLine, updateCartLine } from "@/features/cart/cartThunks";
import { freeShippingProgress, MAX_LINE_QUANTITY } from "@/lib/cart";
import { GARDENER_HANDLE } from "@/lib/gardener";
import { formatMoney, formatPrice } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const money = (amount: string, currency: string) => formatMoney({ amount, currency });

/**
 * Slide-out cart on the cream canvas. Everything between the header and the footer scrolls as one, so the items are
 * never squeezed by the suggestions; the subtotal and Checkout stay pinned at the bottom.
 */
export default function MiniCart() {
  const dispatch = useAppDispatch();
  const { cart, open, busy, error, upsell } = useAppSelector((state) => state.cart);
  const lines = cart?.lines ?? [];
  const contents = lines.map((line) => line.slug).join(",");
  const count = lines.reduce((sum, line) => sum + line.quantity, 0);
  const close = () => dispatch(setCartOpen(false));

  // Suggestions follow what is in the cart; they are only fetched while the panel is open.
  useEffect(() => {
    if (open && contents) void dispatch(loadUpsell());
  }, [open, contents, dispatch]);

  // Free shipping is a claim the site already makes (shipping page); shown only for the shop's own currency.
  const progress =
    cart && cart.subtotal.currency === store.currency
      ? freeShippingProgress(cart.subtotal.amount, store.shipping.freeThreshold)
      : null;
  const showGardener =
    lines.some((line) => line.slug !== GARDENER_HANDLE) &&
    !lines.some((line) => line.slug === GARDENER_HANDLE);

  return (
    <Sheet open={open} onOpenChange={(next) => dispatch(setCartOpen(next))}>
      <SheetContent
        side="right"
        className="flex w-full max-w-md flex-col border-border bg-cream p-0 text-forest-deep sm:w-[26rem]"
        closeClassName="right-3 top-3 flex size-11 items-center justify-center rounded-full text-forest opacity-100 hover:bg-forest/5 data-[state=open]:bg-transparent [&_svg]:size-5"
      >
        <SheetHeader className="border-b border-border px-6 py-4 pr-16 text-left">
          <SheetTitle className="flex items-baseline gap-2 font-display text-2xl text-forest">
            Your cart
            {count > 0 ? (
              <span className="font-sans text-sm font-normal text-muted-foreground">
                {count} {count === 1 ? "item" : "items"}
              </span>
            ) : null}
          </SheetTitle>
        </SheetHeader>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <span className="flex size-16 items-center justify-center rounded-full bg-sage-light text-forest">
              <ShoppingBag className="size-7" aria-hidden />
            </span>
            <p className="font-display text-2xl text-forest">Your cart is empty</p>
            <p className="text-sm text-muted-foreground">
              Find a plant that suits your light and your space.
            </p>
            <Link
              href="/shop"
              onClick={close}
              className="inline-flex min-h-12 items-center rounded-full bg-forest px-8 text-sm font-semibold text-cream transition-colors hover:bg-forest-deep"
            >
              Shop all plants
            </Link>
            <Link
              href="/plant-finder"
              onClick={close}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-forest underline underline-offset-4 hover:text-forest-deep"
            >
              Not sure? Try the Plant Finder
            </Link>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto" aria-busy={busy}>
              {progress ? (
                <div className="border-b border-border bg-sage-light/50 px-6 py-3">
                  <p className="flex items-center gap-2 text-sm text-forest">
                    <Truck className="size-4 shrink-0" aria-hidden />
                    {progress.remainingCents > 0 ? (
                      <span>
                        You&apos;re{" "}
                        <strong className="font-semibold">
                          {money((progress.remainingCents / 100).toFixed(2), store.currency)}
                        </strong>{" "}
                        away from free shipping
                      </span>
                    ) : (
                      <span className="font-semibold">Your order ships free</span>
                    )}
                  </p>
                  <div
                    role="progressbar"
                    aria-label="Progress to free shipping"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(progress.ratio * 100)}
                    className="mt-2 h-1.5 overflow-hidden rounded-full bg-cream"
                  >
                    <div
                      className="h-full rounded-full bg-forest transition-[width] duration-500"
                      style={{ width: `${progress.ratio * 100}%` }}
                    />
                  </div>
                </div>
              ) : null}

              <ul className="divide-y divide-border px-6">
                {lines.map((line) => (
                  <li key={line.id} className="flex gap-4 py-5">
                    <Link href={`/products/${line.slug}`} onClick={close} className="shrink-0">
                      {line.image ? (
                        <Image
                          src={line.image}
                          alt={line.name}
                          width={192}
                          height={240}
                          sizes="96px"
                          className="aspect-[4/5] w-24 rounded-lg bg-sand object-cover ring-1 ring-border"
                        />
                      ) : null}
                    </Link>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <Link
                            href={`/products/${line.slug}`}
                            onClick={close}
                            className="font-display text-lg leading-snug text-forest transition-colors hover:text-forest-deep"
                          >
                            {line.name}
                          </Link>
                          {line.variantTitle ? (
                            <p className="text-xs text-muted-foreground">{line.variantTitle}</p>
                          ) : null}
                          {line.quantity > 1 ? (
                            <p className="text-xs text-muted-foreground">
                              {money(line.unitPrice, cart!.subtotal.currency)} each
                            </p>
                          ) : null}
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-forest">
                          {money(line.lineTotal, cart!.subtotal.currency)}
                        </span>
                      </div>
                      <div className="mt-auto flex items-center justify-between gap-3 pt-3">
                        <div className="flex items-center rounded-full border border-border bg-card">
                          <button
                            type="button"
                            disabled={busy || line.quantity <= 1}
                            onClick={() =>
                              void dispatch(
                                updateCartLine({ lineId: line.id, quantity: line.quantity - 1 }),
                              )
                            }
                            aria-label={`Decrease quantity of ${line.name}`}
                            className="flex size-11 items-center justify-center rounded-full text-forest transition-colors hover:bg-forest/5 disabled:opacity-40"
                          >
                            <Minus className="size-4" aria-hidden />
                          </button>
                          <span
                            className="min-w-6 text-center text-sm font-semibold"
                            aria-label={`Quantity ${line.quantity}`}
                          >
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={busy || line.quantity >= MAX_LINE_QUANTITY}
                            onClick={() =>
                              void dispatch(
                                updateCartLine({ lineId: line.id, quantity: line.quantity + 1 }),
                              )
                            }
                            aria-label={`Increase quantity of ${line.name}`}
                            className="flex size-11 items-center justify-center rounded-full text-forest transition-colors hover:bg-forest/5 disabled:opacity-40"
                          >
                            <Plus className="size-4" aria-hidden />
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void dispatch(removeCartLine({ lineId: line.id }))}
                          aria-label={`Remove ${line.name}`}
                          className="min-h-11 px-1 text-sm text-muted-foreground underline underline-offset-4 transition-colors hover:text-forest disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {upsell.length > 0 ? (
                <section aria-labelledby="upsell-heading" className="border-t border-border py-5">
                  <h3 id="upsell-heading" className="px-6 font-display text-lg text-forest">
                    Complete the set
                  </h3>
                  <ul className="mt-3 flex snap-x scroll-px-6 gap-3 overflow-x-auto px-6 pb-1">
                    {upsell.map((item) => (
                      <li
                        key={item.slug}
                        className="flex w-36 shrink-0 snap-start flex-col rounded-xl bg-card p-2 ring-1 ring-border"
                      >
                        <Link href={`/products/${item.slug}`} onClick={close} className="block">
                          <Image
                            src={item.image}
                            alt=""
                            width={256}
                            height={256}
                            sizes="128px"
                            className="aspect-square w-full rounded-lg bg-sand object-cover"
                          />
                          <span className="mt-2 line-clamp-2 block text-sm font-semibold leading-snug text-forest hover:text-forest-deep">
                            {item.name}
                          </span>
                        </Link>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatPrice(item.price)}
                        </p>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void dispatch(addToCart({ variantId: item.variantId }))}
                          aria-label={`Add to cart: ${item.name}`}
                          className="mt-2 flex min-h-11 w-full items-center justify-center gap-1 rounded-full border border-forest/30 text-xs font-semibold text-forest transition-colors hover:bg-forest hover:text-cream disabled:opacity-50"
                        >
                          <Plus className="size-3.5" aria-hidden />
                          Add
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {showGardener ? (
                <aside aria-labelledby="gardener-nudge-heading" className="px-6 pb-6">
                  <div className="flex items-center gap-3 rounded-2xl bg-forest p-4 text-cream">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-cream/10">
                      <Sprout className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 id="gardener-nudge-heading" className="text-sm font-semibold">
                        Add a gardener to look after them
                      </h3>
                      <p className="text-xs text-cream/75">
                        Regular visits to water, feed and prune.
                      </p>
                    </div>
                    <Link
                      href="/gardener-services"
                      onClick={close}
                      aria-label="See gardener plans"
                      className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-cream px-4 text-xs font-semibold text-forest-deep transition-colors hover:bg-sage-light"
                    >
                      See plans
                    </Link>
                  </div>
                </aside>
              ) : null}
            </div>

            <div className="border-t border-border bg-card px-6 pb-6 pt-4 shadow-[0_-8px_24px_-16px_rgb(0_0_0/0.25)]">
              {error ? (
                <p role="alert" className="mb-3 text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Subtotal</span>
                <span className="font-display text-2xl text-forest">
                  {money(cart!.subtotal.amount, cart!.subtotal.currency)}
                </span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Shipping and taxes are calculated at checkout.
              </p>
              <a
                href={cart!.checkoutUrl}
                className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-clay-deep text-sm font-semibold text-cream transition-colors hover:bg-forest-deep"
              >
                <Lock className="size-4" aria-hidden />
                Checkout
              </a>
              <button
                type="button"
                onClick={close}
                className="mt-2 flex min-h-11 w-full items-center justify-center text-sm font-semibold text-forest underline-offset-4 hover:underline"
              >
                Continue shopping
              </button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
