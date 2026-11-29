"use client";

import Link from "next/link";

import { COMMUNITY } from "@/lib/community-names";
import { useAppSelector } from "@/store/hooks";

const tabs = [
  { href: "/account", label: "Details" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/wishlist", label: "Wishlist" },
  { href: "/account/vault", label: COMMUNITY.saved },
] as const;

/**
 * Section tabs shared by the account pages. They are shown only to a signed-in member: before the session is
 * known (or for a visitor who is about to be sent to sign in) an empty space of the same height is kept, so the
 * page neither flashes menus nor jumps.
 */
export default function AccountNav({ current }: { current: (typeof tabs)[number]["href"] }) {
  const status = useAppSelector((state) => state.auth.status);
  if (status !== "authenticated") return <div aria-hidden className="mb-8 h-14" />;
  return (
    <nav
      aria-label="Account sections"
      className="mb-8 inline-flex max-w-full overflow-x-auto rounded-full bg-sage-light/70 p-1.5"
    >
      {tabs.map((tab) => {
        const active = tab.href === current;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-5 text-sm font-semibold transition-all duration-300 sm:px-6 ${
              active
                ? "bg-forest text-cream shadow-md"
                : "text-forest/75 hover:bg-cream/70 hover:text-forest"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
