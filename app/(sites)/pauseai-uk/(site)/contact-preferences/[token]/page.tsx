import type { Metadata } from "next";
import ProsePage from "@/components/ui/ProsePage";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { linkSettings } from "../../../../_components/contact-preferences/pages";

export const metadata: Metadata = { title: emailSettingsCopy.settings.title, robots: { index: false } };

type Params = { params: Promise<{ token: string }> };

/** Someone's contact preferences, from a link we emailed them. */
export default async function EmailSettingsPage({ params }: Params) {
  return <ProsePage>{await linkSettings((await params).token)}</ProsePage>;
}
