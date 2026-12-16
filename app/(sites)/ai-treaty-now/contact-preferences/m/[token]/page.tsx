import type { Metadata } from "next";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { treatySite } from "@/lib/content/ai-treaty-now/march";
import { copySettings } from "../../../../_components/contact-preferences/pages";
import TreatyProse from "../../../_components/TreatyProse";

export const metadata: Metadata = {
  title: { absolute: `${emailSettingsCopy.settings.title} — ${treatySite.name}` },
  robots: { index: false },
};

type Params = { params: Promise<{ token: string }> };

/** Someone's contact preferences at AI Treaty Now, from the unsubscribe link in one of its emails, with its button first. */
export default async function TreatyCopySettingsPage({ params }: Params) {
  return <TreatyProse>{await copySettings((await params).token)}</TreatyProse>;
}
