import type { Metadata } from "next";
import { connection } from "next/server";
import { siteCampaign } from "@/lib/campaigns/made-campaigns.server";
import { PAUSECON_LOBBY_CAMPAIGN, PAUSECON_SIGN_UP_PATH, pauseConBedsOpen } from "@/lib/conferences/pausecon-uk-2027";
import { campaignPath } from "@/lib/content/campaigns";
import { pauseConIsOpen } from "@/lib/conferences/pausecon-uk-2027.server";
import { pauseConSignupCopy as copy } from "@/lib/content/pausecon-signup";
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
  const campaign = await siteCampaign(PAUSECON_LOBBY_CAMPAIGN);
  return (
    <main id="main">
      <PauseConSignUp
        open={await pauseConIsOpen()}
        bedsOpen={pauseConBedsOpen(now())}
        lobbyCampaign={campaign && campaignPath(campaign)}
        turnstileSiteKey={config.turnstileSiteKey}
      />
    </main>
  );
}
