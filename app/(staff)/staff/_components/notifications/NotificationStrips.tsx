import type { ReactNode } from "react";
import Bubble from "@/components/ui/Bubble";
import { buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import { gmailMessageLink } from "@/lib/gmail-links";
import type { NotificationMessage, NotificationStrip, StripWatched } from "@/lib/notifications/records.server";
import { staffMemberText } from "@/lib/staff-member";
import ExternalLink from "../ui/ExternalLink";
import OpenInGmail from "../ui/OpenInGmail";
import StaffLink from "../ui/StaffLink";
import Strip from "../ui/Strip";
import Badge from "../ui/Badge";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./NotificationStrips.module.css";
import watchingStyles from "./Watching.module.css";
import { WatchForm, type WatchAction } from "./Watching";
import WatcherList from "./WatcherList";
import { notificationsCopy } from "./copy";

const copy = notificationsCopy.strips;

/** What follows the link in Gmail of an email its strip offers to read again: the page's own button for it. */
export type ReadAgainButton = (message: NotificationMessage) => ReactNode;

/** Each strip's button's look, whether it goes to a staff page or leaves the site. */
const BUTTON = buttonClass({ variant: "primary", size: "small", fit: true });

/**
 * What starts or stops the viewer watching what a strip is about, the
 * page's own: a mailing's or broadcast's, or a conference's, by its ID, or a campaign's, by its slug.
 */
export type StripWatch = { mailing?: WatchAction; campaign?: WatchAction; conference?: WatchAction };

/** What a strip's watch is about, as its page's action takes it: which action, and the form's field and value. */
function watchField(about: StripWatched): { on: keyof StripWatch; name: "id" | "slug"; value: number | string } {
  if ("mailing" in about) return { on: "mailing", name: "id", value: about.mailing };
  if ("campaign" in about) return { on: "campaign", name: "slug", value: about.campaign };
  return { on: "conference", name: "id", value: about.conference };
}

/**
 * How many things a strip counts, in the sidebar count's colour: orange,
 * and saying so, if it's yours; grey if not. Resting a mouse on it, or pressing it, opens a bubble of
 * who it's for, each with why, as Watching's is; and, for a strip about
 * something watched that `actions` can start or stop watching, Watch or
 * Stop watching at its foot (WatchForm).
 */
function Whose({
  id,
  yours,
  count,
  people,
  watch,
  actions,
}: Pick<NotificationStrip, "id" | "yours" | "count" | "people" | "watch"> & { actions?: StripWatch }) {
  const field = watch && watchField(watch.about);
  const action = field && actions?.[field.on];
  return (
    <Bubble
      id={`whose-${id}`}
      trigger={styles.whose}
      name={copy.whose.name(count, yours)}
      className={watchingStyles.bubble}
      label={<Badge tone={yours ? "orange" : "grey"}>{yours ? copy.whose.yours(count) : count}</Badge>}
      hover
    >
      <div className={watchingStyles.box}>
        <WatcherList watchers={people} heading={notificationsCopy.watching.heading} none={copy.whose.anyone} />
        {watch && action && (
          <WatchForm name={field.name} value={field.value} watching={watch.watching} action={action} />
        )}
      </div>
    </Bubble>
  );
}

/** Everyone `strips` are for, once each, by address, in order. */
const whoseOf = (strips: NotificationStrip[]) => [
  ...new Set(strips.flatMap((strip) => strip.people.map((person) => staffMemberText(person.email)))),
];

/** Where a strip's button goes: a staff page, or a page elsewhere in a new tab. */
function StripButton({ href, action }: { href: string; action: string }) {
  return href.startsWith("/") ? (
    <StaffLink className={BUTTON} href={href}>
      {action}
    </StaffLink>
  ) : (
    // Luma, Gmail or WhatsApp Manager, in a new tab.
    <ExternalLink className={BUTTON} href={href}>
      {action}
    </ExternalLink>
  );
}

/**
 * One notification's strip: its pill and title, its line of detail, and
 * its button, or the emails it's about, a line each with its link in
 * Gmail, and the page's Read again (`readAgain`) after those it can read
 * again; for news, Dismiss too.
 */
function OneStrip({
  strip,
  dismiss,
  readAgain,
  watch,
}: {
  strip: NotificationStrip;
  dismiss: (form: FormData) => Promise<FormResult<"gone">>;
  readAgain?: ReadAgainButton;
  watch?: StripWatch;
}) {
  return (
    <li>
      <Strip
        tone={strip.tone}
        icon={false}
        action={
          <span className={styles.buttons}>
            {strip.href && <StripButton href={strip.href} action={strip.action!} />}
            {strip.news && (
              <ResultForm action={dismiss} says={copy.refusals} atTop={["gone"]}>
                <input type="hidden" name="id" value={strip.id} />
                <SubmitButton variant="ghost" size="small" fit>
                  {copy.dismiss}
                </SubmitButton>
                <Refusal />
              </ResultForm>
            )}
          </span>
        }
      >
        <span className={styles.title}>
          <Whose
            id={strip.id}
            yours={strip.yours}
            count={strip.count}
            people={strip.people}
            watch={strip.watch}
            actions={watch}
          />
          {strip.title}
        </span>
        <span>{strip.detail}</span>
        {strip.messages && (
          <ul className={styles.messages}>
            {strip.messages.map((m) => (
              <li key={m.gmailMessageId}>
                {m.words} <OpenInGmail href={gmailMessageLink(m.account, m.gmailMessageId)} account={m.account} />
                {m.readAgain && readAgain?.(m)}
              </li>
            ))}
          </ul>
        )}
      </Strip>
    </li>
  );
}

/**
 * What waits on a page for someone, a strip each, in its kind's colour:
 * red for something broken or stopped, amber to decide or look into, blue
 * to check, with no icon, as the title says what it is. Each has a pill of
 * how many things it counts (Whose), then what it is and how it clears,
 * with its button; news has Dismiss too (`dismiss`), which ends it for
 * everyone; and with `readAgain`, the page's button, an email the letters
 * inbox can read again has it. With `watch`, the page's own Server Actions, a strip about
 * something watched has Watch or Stop watching in its pill's bubble. Yours show, and so do those nobody watches, so nothing is
 * hidden from everyone; others' fold away under a strip of their own that
 * opens them, for whoever covers for a colleague: a plain strip of
 * how many things they count and whose they are, with Show. Nothing when
 * nothing waits.
 */
export default function NotificationStrips({
  strips,
  dismiss,
  readAgain,
  watch,
}: {
  strips: NotificationStrip[];
  dismiss: (form: FormData) => Promise<FormResult<"gone">>;
  readAgain?: ReadAgainButton;
  watch?: StripWatch;
}) {
  if (strips.length === 0) return null;
  // Someone else's: not yours, and someone's. What's nobody's shows to everyone, so nothing is hidden from all.
  const elsewhere = (strip: NotificationStrip) => !strip.yours && strip.people.length > 0;
  const yours = strips.filter((strip) => !elsewhere(strip));
  const others = strips.filter(elsewhere);
  return (
    <div className={styles.strips}>
      {yours.length > 0 && (
        <ul className={styles.list} aria-label={copy.label}>
          {yours.map((strip) => (
            <OneStrip key={strip.id} strip={strip} dismiss={dismiss} readAgain={readAgain} watch={watch} />
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <details className={styles.others}>
          <Strip
            as="summary"
            action={
              <span className={buttonClass({ variant: "ghost", size: "small", fit: true })}>
                <span className={styles.show}>{copy.others.show}</span>
                <span className={styles.hide}>{copy.others.hide}</span>
              </span>
            }
          >
            <span className={styles.title}>
              <Badge tone="grey">{others.reduce((sum, strip) => sum + strip.count, 0)}</Badge>
              {copy.others.summary(yours.length > 0, whoseOf(others))}
            </span>
          </Strip>
          <ul className={styles.list} aria-label={copy.others.label}>
            {others.map((strip) => (
              <OneStrip key={strip.id} strip={strip} dismiss={dismiss} readAgain={readAgain} watch={watch} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
