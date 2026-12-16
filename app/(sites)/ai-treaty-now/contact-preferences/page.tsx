import type { Metadata } from "next";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { treatySite } from "@/lib/content/ai-treaty-now/march";
import { startSettings } from "../../_components/contact-preferences/pages";
import TreatyProse from "../_components/TreatyProse";

export const metadata: Metadata = {
  title: { absolute: `${emailSettingsCopy.start.title} — ${treatySite.name}` },
  description: emailSettingsCopy.start.description(treatySite.name),
  alternates: { canonical: "/contact-preferences" },
};

/** Asking for a link to your contact preferences, at AI Treaty Now. */
export default async function TreatyContactPreferencesPage() {
  return <TreatyProse>{await startSettings()}</TreatyProse>;
}
