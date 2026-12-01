import Bubble from "@/components/ui/Bubble";
import { buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { NotificationStrip } from "@/lib/email/notify.server";
import { staffMemberText } from "@/lib/staff-member";
import ExternalLink from "../ui/ExternalLink";
import StaffLink from "../ui/StaffLink";
import Strip from "../ui/Strip";
import Badge from "../ui/Badge";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./NotificationStrips.module.css";
import watchingStyles from "./Watching.module.css";
import WatcherList from "./WatcherList";
import { emailCopy } from "./copy";

const copy = emailCopy.notificationStrips;

/** Each strip's button's look, whether it goes to a staff page or leaves the site. */
const BUTTON = buttonClass({ variant: "primary", size: "small", fit: true });

/**
 * How many things a strip counts, in the sidebar count's colour: orange,
 * and saying so, if it's yours; grey if not. Resting a mouse on it, or pressing it, opens a bubble of
 * who it's for, each with why, the Watch button's list.
 */
function Whose({
  id,
  yours,
  count,
  people,
  category,
}: Pick<NotificationStrip, "id" | "yours" | "count" | "people" | "category">) {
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
        <WatcherList
          watchers={people}
          category={category}
          heading={emailCopy.watching.heading}
          none={copy.whose.anyone}
        />
      </div>
    </Bubble>
  );
}

/** Everyone `strips` are for, once each, by address, in order. */
const whoseOf = (strips: NotificationStrip[]) => [
  ...new Set(strips.flatMap((strip) => strip.people.map((person) => staffMemberText(person.email)))),
];

/** One notification's strip: its pill and title, its line of detail, and its button; for news, Dismiss too. */
function OneStrip({
  strip,
  dismiss,
}: {
  strip: NotificationStrip;
  dismiss: (form: FormData) => Promise<FormResult<"gone">>;
}) {
  return (
    <li>
      <Strip
        tone={strip.tone}
        icon={false}
        action={
          <span className={styles.buttons}>
            {strip.href.startsWith("/") ? (
              <StaffLink className={BUTTON} href={strip.href}>
                {strip.action}
              </StaffLink>
            ) : (
              // Luma, Gmail or WhatsApp Manager, in a new tab.
              <ExternalLink className={BUTTON} href={strip.href}>
                {strip.action}
              </ExternalLink>
            )}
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
            category={strip.category}
          />
          {strip.title}
        </span>
        <span>{strip.detail}</span>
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
 * everyone. Yours show, and so do those nobody watches, so nothing is
 * hidden from everyone; others' fold away under a strip of their own that
 * opens them, for whoever covers for a colleague: a plain strip of
 * how many things they count and whose they are, with Show. Nothing when
 * nothing waits.
 */
export default function NotificationStrips({
  strips,
  dismiss,
}: {
  strips: NotificationStrip[];
  dismiss: (form: FormData) => Promise<FormResult<"gone">>;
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
            <OneStrip key={strip.id} strip={strip} dismiss={dismiss} />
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
              <OneStrip key={strip.id} strip={strip} dismiss={dismiss} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
