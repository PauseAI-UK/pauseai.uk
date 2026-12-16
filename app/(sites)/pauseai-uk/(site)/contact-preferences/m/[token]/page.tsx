import type { Metadata } from "next";
import ProsePage from "@/components/ui/ProsePage";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { copySettings } from "../../../../../_components/contact-preferences/pages";

export const metadata: Metadata = { title: emailSettingsCopy.settings.title, robots: { index: false } };

type Params = { params: Promise<{ token: string }> };

/** Someone's contact preferences, from the unsubscribe link in one of our emails, with its button first. */
export default async function EmailSettingsFromCopyPage({ params }: Params) {
  return <ProsePage>{await copySettings((await params).token)}</ProsePage>;
}
