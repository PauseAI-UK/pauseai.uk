import { found } from "@/lib/found";
import { config } from "@/lib/server/config.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { copyPage, linkPage } from "@/lib/supporters/email-settings.server";
import { LINK_DAYS } from "@/lib/supporters/preference-links.server";
import {
  askForLinkNow,
  liftNoBulkNow,
  resendLinkNow,
  saveSettingsNow,
  stopEverythingNow,
  unsubscribeNow,
} from "./actions";
import EmailSettings from "./EmailSettings";
import SettingsStart from "./SettingsStart";

// The contact preferences page as every organisation's site has it, at
// /contact-preferences on its own address, each inside its site's own frame:
// asking for a link; the page a link asked for opens; and the page an
// email's unsubscribe link opens. Each is the organisation's whose address
// it's at, its words and cards its own, loaded here for the site's page to
// put in its frame.

const ACTIONS = {
  save: saveSettingsNow,
  lift: liftNoBulkNow,
  stopAll: stopEverythingNow,
  unsubscribe: unsubscribeNow,
  resend: resendLinkNow,
};

/** Asking for a link to your contact preferences. */
export async function startSettings() {
  const { name } = await currentOrganisation();
  return <SettingsStart ask={askForLinkNow} days={LINK_DAYS} name={name} turnstileSiteKey={config.turnstileSiteKey} />;
}

/** Someone's contact preferences, from a link we emailed them, by its `token`. */
export async function linkSettings(token: string) {
  const [state, organisation] = await Promise.all([linkPage(token), currentOrganisation()]);
  const opened = found(state);
  return (
    <EmailSettings
      organisation={organisation}
      opened={opened}
      unsubscribe={opened.unsubscribe}
      initial={opened.view}
      actions={ACTIONS}
    />
  );
}

/** Someone's contact preferences, from the unsubscribe link in one of our emails, by its `token`, with its button first. */
export async function copySettings(token: string) {
  const [state, organisation] = await Promise.all([copyPage(token), currentOrganisation()]);
  const opened = found(state);
  return (
    <EmailSettings
      organisation={organisation}
      opened={opened}
      unsubscribe={opened.unsubscribe}
      initial={opened.view}
      actions={ACTIONS}
    />
  );
}
