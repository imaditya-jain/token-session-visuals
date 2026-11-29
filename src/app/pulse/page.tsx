import type { Metadata } from "next";

import PulseApp from "@/components/pulse/PulseApp";
import Header from "@/components/storefront/Header";
import { Footer } from "@/components/storefront/sections";
import { COMMUNITY } from "@/lib/community-names";

export const metadata: Metadata = {
  title: `${COMMUNITY.section} — Fernwood`,
  description: COMMUNITY.tagline,
  alternates: { canonical: COMMUNITY.sectionPath },
};

export default function PulsePage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />
      <main className="mx-auto max-w-3xl px-4 pb-20 pt-10 sm:px-6">
        <header className="mb-8 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-clay">Community</p>
          <h1 className="mt-2 font-display text-5xl font-medium tracking-tight text-forest sm:text-6xl">
            {COMMUNITY.section}
          </h1>
          <p className="mx-auto mt-3 max-w-md text-muted-foreground">{COMMUNITY.tagline}</p>
        </header>
        <PulseApp />
      </main>
      <Footer />
    </div>
  );
}
