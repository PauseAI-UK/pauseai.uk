import type { Metadata } from "next";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { linkSettings } from "../../../_components/contact-preferences/pages";
import FreezeProse from "../../_components/FreezeProse";

export const metadata: Metadata = {
  title: { absolute: `${emailSettingsCopy.settings.title} — ${freezeSite.name}` },
  robots: { index: false },
};

type Params = { params: Promise<{ token: string }> };

/** Someone's contact preferences at Safe AI Alliance US, from a link we emailed them. */
export default async function FreezeLinkSettingsPage({ params }: Params) {
  return <FreezeProse>{await linkSettings((await params).token)}</FreezeProse>;
}
