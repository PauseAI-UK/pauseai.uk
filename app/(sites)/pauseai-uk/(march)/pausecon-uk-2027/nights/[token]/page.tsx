import type { Metadata } from "next";
import { connection } from "next/server";
import { pauseConNightsOpened } from "@/lib/conferences/pausecon-nights.server";
import { pauseConNightsCopy as copy } from "@/lib/content/pauseai-uk/pausecon-nights";
import PauseConNights from "../../_components/PauseConNights";

// Each link is one person's, so no search engine keeps it.
export const metadata: Metadata = { title: copy.meta.title, robots: { index: false } };

/**
 * PauseCon UK 2027's nights form, for the person whose approved bed's
 * link has `token`; or that they've sent it already, or that the link is
 * no one's.
 */
export default async function PauseConNightsPage({ params }: { params: Promise<{ token: string }> }) {
  await connection();
  const { token } = await params;
  return (
    <main id="main">
      <PauseConNights token={token} opened={await pauseConNightsOpened(token)} />
    </main>
  );
}
