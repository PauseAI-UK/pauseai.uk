import type { Metadata } from "next";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { copySettings } from "../../../../_components/contact-preferences/pages";
import FreezeProse from "../../../_components/FreezeProse";

export const metadata: Metadata = {
  title: { absolute: `${emailSettingsCopy.settings.title} — ${freezeSite.name}` },
  robots: { index: false },
};

type Params = { params: Promise<{ token: string }> };

/** Someone's contact preferences at Safe AI Alliance US, from the unsubscribe link in one of its emails, with its button first. */
export default async function FreezeCopySettingsPage({ params }: Params) {
  return <FreezeProse>{await copySettings((await params).token)}</FreezeProse>;
}
