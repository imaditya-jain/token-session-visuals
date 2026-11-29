"use client";

import { ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import WishlistButton from "@/components/storefront/WishlistButton";
import { setCartOpen } from "@/features/cart/cartSlice";
import { addToCart } from "@/features/cart/cartThunks";
import { formatPrice } from "@/lib/format";
import type { ReelProductDto } from "@/lib/reels";
import { useAppDispatch, useAppSelector } from "@/store/hooks";

/**
 * The plants and products tagged in a post, with the two things a visitor wants to do next: add to the wishlist or
 * the cart. This is where community content turns into a sale, so it is shown first, never hidden behind a tap.
 * `dark` is for the full-screen viewers.
 */
export default function ShopThis({
  products,
  dark = false,
  onInteract,
}: {
  products: ReelProductDto[];
  dark?: boolean;
  onInteract?: () => void;
}) {
  const dispatch = useAppDispatch();
  const busy = useAppSelector((state) => state.cart.busy);
  if (products.length === 0) return null;

  const add = async (product: ReelProductDto) => {
    if (!product.variantId) return;
    onInteract?.();
    if (await dispatch(addToCart({ variantId: product.variantId })).unwrap())
      dispatch(setCartOpen(true));
  };

  return (
    <section aria-label="Shop this" className="w-full">
      <h3
        className={`mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] ${dark ? "text-cream/80" : "text-clay"}`}
      >
        <ShoppingBag className="size-3.5" aria-hidden /> Shop this
      </h3>
      <ul className="space-y-2">
        {products.map((product) => (
          <li
            key={product.handle}
            className={`flex items-center gap-3 rounded-2xl p-2 ${dark ? "bg-black/45 backdrop-blur-md" : "bg-background ring-1 ring-border/60"}`}
          >
            <Link
              href={`/products/${product.handle}`}
              {...(onInteract ? { onClick: onInteract } : {})}
              className="flex min-w-0 flex-1 items-center gap-3"
            >
              {product.image ? (
                <Image
                  src={product.image}
                  alt=""
                  width={96}
                  height={120}
                  sizes="48px"
                  className="aspect-[4/5] w-12 shrink-0 rounded-lg object-cover"
                />
              ) : null}
              <span className="min-w-0">
                <span
                  className={`block truncate text-sm font-semibold ${dark ? "text-cream" : "text-forest"}`}
                >
                  {product.name}
                </span>
                <span className={`text-xs ${dark ? "text-cream/70" : "text-muted-foreground"}`}>
                  {product.inStock ? formatPrice(product.price) : "Sold out"}
                </span>
              </span>
            </Link>
            <WishlistButton
              handle={product.handle}
              name={product.name}
              className={dark ? "" : "ring-1 ring-border/60"}
            />
            {product.inStock && product.variantId ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => void add(product)}
                aria-label={`Add to cart: ${product.name}`}
                className="flex h-11 shrink-0 items-center rounded-full bg-forest px-4 text-xs font-semibold text-cream transition-colors hover:bg-forest-deep disabled:opacity-50"
              >
                Add
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
