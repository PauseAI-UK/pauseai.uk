import type { Metadata } from "next";
import ProsePage from "@/components/ui/ProsePage";
import { emailSettingsCopy } from "@/lib/content/email-settings";
import { pageMetadata } from "@/lib/metadata";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { startSettings } from "../../../_components/contact-preferences/pages";

export async function generateMetadata(): Promise<Metadata> {
  return pageMetadata({
    title: emailSettingsCopy.start.title,
    description: emailSettingsCopy.start.description((await currentOrganisation()).name),
    path: "/contact-preferences",
  });
}

/** Asking for a link to your contact preferences. */
export default async function EmailSettingsStartPage() {
  return <ProsePage>{await startSettings()}</ProsePage>;
}
