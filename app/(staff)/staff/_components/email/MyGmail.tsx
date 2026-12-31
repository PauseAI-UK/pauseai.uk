import { staffHref } from "@/lib/staff-links";
import { hasPart, isOwnAddress, type Organisation } from "@/lib/organisations";
import Marked, { type MarkedParts } from "@/components/ui/Marked";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { GmailAccount } from "@/lib/email/gmail-accounts.server";
import type { FormResult } from "@/lib/form-result";
import { staffDate } from "@/lib/staff-time";
import { GmailConnect, GmailOutcome, SentToday } from "./GmailConnect";
import styles from "./MyGmail.module.css";
import { Card } from "../ui/Grid";
import { Refusal, ResultForm } from "../ui/ResultForm";
import StaffLink from "../ui/StaffLink";
import { emailCopy } from "./copy";
import { shellCopy } from "../shell/copy";

const copy = emailCopy.gmail;

/** The pages the words on what's kept lead to. */
const KEPT_UNDER: MarkedParts = {
  "one-off": (words) => <StaffLink href={`${staffHref.correspondence}?type=one-off`}>{words}</StaffLink>,
  mailings: () => <StaffLink href={staffHref.mailings}>{shellCopy.nav.parts["politicians/mailings"]}</StaffLink>,
  broadcasts: () => <StaffLink href={staffHref.broadcasts}>{shellCopy.nav.parts["supporters/broadcasts"]}</StaffLink>,
};

/**
 * What's kept from this mailbox: all its threads with politicians, or only
 * replies to what's sent from here: mailings, where the organisation has
 * them (`mailings`), and from hello@ broadcasts too. Nothing where neither
 * is sent from it.
 */
function KeptNote({ keeps, broadcasts, mailings }: { keeps: boolean; broadcasts: boolean; mailings: boolean }) {
  if (!mailings && !broadcasts) return null;
  const words = !mailings
    ? copy.notKeptBroadcastsAlone
    : keeps
      ? copy.kept
      : broadcasts
        ? copy.notKeptBroadcasts
        : copy.notKept;
  return (
    <p>
      <em>
        <Marked words={words} parts={KEPT_UNDER} />
      </em>
    </p>
  );
}

/**
 * Your Gmail, a card in your own page's right-hand column, tinted as what's beside your notifications, its title saying whether it's
 * connected, and for the letters inbox, that it sends supporters' letters: how connecting ended, if Google has just sent you back; then,
 * connected, since when and today's sends, whether threads with politicians
 * are kept from it, with Disconnect; or what
 * connecting means, and the button. Nothing for someone not at the
 * organisation's own domain, as only its own mailboxes connect there.
 */
export default function MyGmail({
  me,
  lettersInbox = false,
  account,
  outcome,
  disconnect,
  keepsThreads = false,
  sendsBroadcasts = false,
  organisation,
}: {
  /** Who's logged in. */
  me: string;
  /** Whether that's the letters inbox. */
  lettersInbox?: boolean;
  account: GmailAccount | undefined;
  /** How connecting ended, if Google has just sent you back. */
  outcome: string;
  /** Disconnects it, and comes back to the page, so it's never refused. */
  disconnect: (form: FormData) => Promise<FormResult<never>>;
  /** Whether threads with politicians are kept from it. */
  keepsThreads?: boolean;
  /** Whether it's the address broadcasts go from, so replies to them are kept from it too. */
  sendsBroadcasts?: boolean;
  organisation: Organisation;
}) {
  if (!isOwnAddress(organisation, me)) return null;
  return (
    <Card
      look="aside"
      id="gmail"
      title={
        lettersInbox
          ? account
            ? copy.lettersInboxConnectedTitle
            : copy.lettersInboxTitle
          : account
            ? copy.connectedTitle
            : copy.title
      }
    >
      <div className={styles.body}>
        <GmailOutcome outcome={outcome} me={me} lettersInbox={lettersInbox} />
        {account ? (
          <>
            {!lettersInbox && (
              <KeptNote
                keeps={keepsThreads}
                broadcasts={sendsBroadcasts}
                mailings={hasPart(organisation, "politicians/mailings")}
              />
            )}
            <p>
              {copy.connected(staffDate(account.connectedAt, organisation))}{" "}
              <SentToday sent={account.sentToday} lettersInbox={lettersInbox} />
            </p>
            <ResultForm action={disconnect} says={{}}>
              <SubmitButton variant="ghost" size="small" fit>
                {copy.disconnect}
              </SubmitButton>
              <Refusal />
            </ResultForm>
          </>
        ) : (
          <GmailConnect back={staffHref.me} lettersInbox={lettersInbox} />
        )}
      </div>
    </Card>
  );
}
