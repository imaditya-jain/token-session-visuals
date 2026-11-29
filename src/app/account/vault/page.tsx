import type { Metadata } from "next";

import AccountNav from "@/components/account/AccountNav";
import AuthShell from "@/components/auth/AuthShell";
import PulseVault from "@/components/pulse/PulseVault";
import { COMMUNITY } from "@/lib/community-names";

export const metadata: Metadata = {
  title: `My ${COMMUNITY.saved} — Fernwood`,
  robots: { index: false, follow: false },
  alternates: { canonical: "/account/vault" },
};

export default function VaultPage() {
  return (
    <AuthShell eyebrow="Your account" title={`My ${COMMUNITY.saved}`} wide>
      <AccountNav current="/account/vault" />
      <PulseVault />
    </AuthShell>
  );
}
