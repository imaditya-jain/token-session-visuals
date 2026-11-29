import Link from "next/link";

const PROMOS = {
  gardener: {
    eyebrow: "Gardener visits",
    title: "Too busy to garden? We'll come to you.",
    text: "Regular visits to water, feed and prune, on a plan that suits you.",
    href: "/gardener-services",
    cta: "See gardener plans",
  },
  wholesale: {
    eyebrow: "Wholesale",
    title: "Planting for a business or a project?",
    text: "Trade pricing for cafés, offices, landscapers and resellers.",
    href: "/wholesale",
    cta: "Apply for wholesale",
  },
} as const;

/** A quiet card between posts that points to the services that bring repeat customers. */
export default function PromoCard({ kind }: { kind: keyof typeof PROMOS }) {
  const promo = PROMOS[kind];
  return (
    <aside className="rounded-3xl bg-forest-deep p-6 text-cream sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sage">{promo.eyebrow}</p>
      <h3 className="mt-2 font-display text-2xl font-medium">{promo.title}</h3>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-cream/80">{promo.text}</p>
      <Link
        href={promo.href}
        className="mt-4 inline-flex min-h-11 items-center rounded-full bg-cream px-6 text-sm font-semibold text-forest-deep hover:bg-sage-light"
      >
        {promo.cta}
      </Link>
    </aside>
  );
}
