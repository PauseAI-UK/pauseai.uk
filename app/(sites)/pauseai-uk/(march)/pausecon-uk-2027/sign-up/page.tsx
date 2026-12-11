import type { Metadata } from "next";
import { connection } from "next/server";
import { siteCampaignPath } from "@/lib/campaigns/made-campaigns.server";
import { PAUSECON_LOBBY_CAMPAIGN, PAUSECON_SIGN_UP_PATH, pauseConBedsOpen } from "@/lib/conferences/pausecon-uk-2027";
import { pauseConIsOpen } from "@/lib/conferences/pausecon-uk-2027.server";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { pageMetadata } from "@/lib/metadata";
import { now } from "@/lib/now";
import { config } from "@/lib/server/config.server";
import PauseConSignUp from "../_components/PauseConSignUp";

export const metadata: Metadata = pageMetadata({
  title: copy.meta.title,
  description: copy.meta.description,
  path: PAUSECON_SIGN_UP_PATH,
});

/**
 * PauseCon UK 2027's sign-up form, which its page's buttons lead to, with
 * the lobby's campaign once staff have made it.
 */
export default async function PauseConSignUpPage() {
  await connection();
  return (
    <main id="main">
      <PauseConSignUp
        open={await pauseConIsOpen()}
        bedsOpen={pauseConBedsOpen(now())}
        lobbyCampaign={await siteCampaignPath(PAUSECON_LOBBY_CAMPAIGN)}
        turnstileSiteKey={config.turnstileSiteKey}
      />
    </main>
  );
}
