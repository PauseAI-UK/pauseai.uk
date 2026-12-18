import type { Metadata } from "next";
import { freezeSite } from "@/lib/content/safeai-us/march";
import PrivacyPolicy from "./_components/PrivacyPolicy";

export const metadata: Metadata = {
  title: { absolute: `Privacy Policy — ${freezeSite.name}` },
  description: "⁂ How Safe AI Alliance US collects, uses and protects your personal data.",
  alternates: { canonical: "/privacy" },
};

/** Safe AI Alliance US's privacy policy, which the March to Freeze AI's form links to. */
export default function FreezePrivacyPage() {
  return <PrivacyPolicy />;
}
