"use client";

import { Minus, Plus, X } from "lucide-react";
import { useEffect } from "react";
import Image from "next/image";
import Link from "next/link";

import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { setCartOpen } from "@/features/cart/cartSlice";
import { addToCart, loadUpsell, removeCartLine, updateCartLine } from "@/features/cart/cartThunks";
import { MAX_LINE_QUANTITY } from "@/lib/cart";
import { GARDENER_HANDLE } from "@/lib/gardener";
import { formatMoney, formatPrice } from "@/lib/format";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

const money = (amount: string, currency: string) => formatMoney({ amount, currency });

/** Slide-out cart, composed from the existing Sheet and brand tokens (same look as the mobile menu). */
export default function MiniCart() {
  const dispatch = useAppDispatch();
  const { cart, open, busy, error, upsell } = useAppSelector((state) => state.cart);
  const lines = cart?.lines ?? [];
  const contents = lines.map((line) => line.slug).join(",");
  const close = () => dispatch(setCartOpen(false));

  // Suggestions follow what is in the cart; they are only fetched while the panel is open.
  useEffect(() => {
    if (open && contents) void dispatch(loadUpsell());
  }, [open, contents, dispatch]);

  return (
    <Sheet open={open} onOpenChange={(next) => dispatch(setCartOpen(next))}>
      <SheetContent
        side="right"
        className="flex w-full max-w-md flex-col border-border bg-forest p-0 text-cream sm:w-96"
      >
        <SheetHeader className="border-b border-cream/15 px-6 py-5">
          <SheetTitle className="font-display text-2xl text-cream">Your cart</SheetTitle>
        </SheetHeader>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="font-display text-xl text-cream">Your cart is empty</p>
            <Link
              href="/shop"
              onClick={close}
              className="rounded-md bg-cream px-6 py-3 text-sm font-semibold text-forest-deep transition-colors hover:bg-sage-light"
            >
              Shop all plants
            </Link>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-cream/10 overflow-y-auto px-6">
              {lines.map((line) => (
                <li key={line.id} className="flex gap-4 py-5">
                  <Link href={`/products/${line.slug}`} onClick={close} className="shrink-0">
                    {line.image ? (
                      <Image
                        src={line.image}
                        alt={line.name}
                        width={160}
                        height={200}
                        sizes="80px"
                        className="aspect-[4/5] w-20 rounded-md object-cover"
                      />
                    ) : null}
                  </Link>
                  <div className="flex flex-1 flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <Link
                          href={`/products/${line.slug}`}
                          onClick={close}
                          className="font-display text-lg leading-snug text-cream transition-colors hover:text-sage"
                        >
                          {line.name}
                        </Link>
                        {line.variantTitle ? (
                          <p className="text-xs text-sage">{line.variantTitle}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void dispatch(removeCartLine({ lineId: line.id }))}
                        aria-label={`Remove ${line.name}`}
                        className="-mr-2 -mt-1 flex size-11 items-center justify-center rounded-full text-sage transition-colors hover:bg-cream/10 hover:text-cream disabled:opacity-50"
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                    </div>
                    <div className="mt-auto flex items-center justify-between">
                      <div className="flex items-center rounded-md border border-cream/25">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void dispatch(
                              updateCartLine({ lineId: line.id, quantity: line.quantity - 1 }),
                            )
                          }
                          aria-label={`Decrease quantity of ${line.name}`}
                          className="flex size-11 items-center justify-center transition-colors hover:bg-cream/10 disabled:opacity-50"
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
                          className="flex size-11 items-center justify-center transition-colors hover:bg-cream/10 disabled:opacity-50"
                        >
                          <Plus className="size-4" aria-hidden />
                        </button>
                      </div>
                      <span className="text-sm font-semibold">
                        {money(line.lineTotal, cart!.subtotal.currency)}
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {upsell.length > 0 ? (
              <section
                aria-labelledby="upsell-heading"
                className="border-t border-cream/15 px-6 py-5"
              >
                <h3 id="upsell-heading" className="font-display text-lg text-cream">
                  Complete the set
                </h3>
                <ul className="mt-3 space-y-3">
                  {upsell.map((item) => (
                    <li key={item.slug} className="flex items-center gap-3">
                      <Link href={`/products/${item.slug}`} onClick={close} className="shrink-0">
                        <Image
                          src={item.image}
                          alt=""
                          width={96}
                          height={120}
                          sizes="48px"
                          className="aspect-[4/5] w-12 rounded-md object-cover"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link
                          href={`/products/${item.slug}`}
                          onClick={close}
                          className="block truncate text-sm font-semibold text-cream hover:text-sage"
                        >
                          {item.name}
                        </Link>
                        <p className="text-xs text-sage">{formatPrice(item.price)}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void dispatch(addToCart({ variantId: item.variantId }))}
                        aria-label={`Add to cart: ${item.name}`}
                        className="flex h-11 shrink-0 items-center rounded-md border border-cream/25 px-4 text-xs font-semibold text-cream transition-colors hover:bg-cream/10 disabled:opacity-50"
                      >
                        Add
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {lines.some((line) => line.slug !== GARDENER_HANDLE) &&
            !lines.some((line) => line.slug === GARDENER_HANDLE) ? (
              <aside
                aria-labelledby="gardener-nudge-heading"
                className="border-t border-cream/15 px-6 py-5"
              >
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sage">
                  Keep them thriving
                </p>
                <h3 id="gardener-nudge-heading" className="mt-1 font-display text-lg text-cream">
                  Add a gardener to look after them
                </h3>
                <p className="mt-1 text-sm text-cream/75">
                  Regular visits to water, feed and prune.
                </p>
                <Link
                  href="/gardener-services"
                  onClick={close}
                  className="mt-3 inline-flex min-h-11 items-center rounded-full border border-cream/25 px-5 text-sm font-semibold text-cream transition-colors hover:bg-cream/10"
                >
                  See gardener plans
                </Link>
              </aside>
            ) : null}

            <div className="border-t border-cream/15 px-6 py-6">
              {error ? (
                <p role="alert" className="mb-4 text-sm text-sage-light">
                  {error}
                </p>
              ) : null}
              <div className="flex items-baseline justify-between">
                <span className="text-sm text-sage">Subtotal</span>
                <span className="font-display text-xl">
                  {money(cart!.subtotal.amount, cart!.subtotal.currency)}
                </span>
              </div>
              <p className="mt-1 text-xs text-sage">
                Shipping and taxes are calculated at checkout.
              </p>
              <a
                href={cart!.checkoutUrl}
                className="mt-5 flex w-full items-center justify-center rounded-md bg-cream py-3.5 text-sm font-semibold text-forest-deep transition-colors hover:bg-sage-light"
              >
                Checkout
              </a>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
