import type { Metadata } from "next";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { startSettings } from "../../_components/contact-preferences/pages";
import FreezeProse from "../_components/FreezeProse";

export const metadata: Metadata = {
  title: { absolute: `${emailSettingsCopy.start.title} — ${freezeSite.name}` },
  description: emailSettingsCopy.start.description(freezeSite.name),
  alternates: { canonical: "/contact-preferences" },
};

/** Asking for a link to your contact preferences, at Safe AI Alliance US. */
export default async function FreezeContactPreferencesPage() {
  return <FreezeProse>{await startSettings()}</FreezeProse>;
}
