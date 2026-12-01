import Bubble from "@/components/ui/Bubble";
import { buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { NotificationStrip } from "@/lib/email/notify.server";
import StaffLink from "../ui/StaffLink";
import Strip from "../ui/Strip";
import Badge from "../ui/Badge";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./NotificationStrips.module.css";
import watchingStyles from "./Watching.module.css";
import WatcherList from "./WatcherList";
import { emailCopy } from "./copy";

const copy = emailCopy.notificationStrips;

/**
 * How many things a strip counts, in the sidebar count's colour, orange if
 * it's yours. Resting a mouse on it, or pressing it, opens a bubble of
 * who it's for, each with why, the Watch button's list.
 */
function Whose({ id, yours, count, people }: Pick<NotificationStrip, "id" | "yours" | "count" | "people">) {
  return (
    <Bubble
      id={`whose-${id}`}
      trigger={styles.whose}
      name={copy.whose.name(count, yours)}
      className={watchingStyles.bubble}
      label={<Badge tone={yours ? "orange" : "grey"}>{count}</Badge>}
      hover
    >
      <div className={watchingStyles.box}>
        <WatcherList watchers={people} heading={emailCopy.watching.heading} none={copy.whose.anyone} />
      </div>
    </Bubble>
  );
}

/**
 * What waits on a page for someone, a strip each, in its kind's colour:
 * red for something broken or stopped, amber to decide or look into, blue
 * to check, with no icon, as the title says what it is. Each has a pill of
 * how many things it counts (Whose), then what it is and how it clears,
 * with its button; news has Dismiss too (`dismiss`), which ends it for
 * everyone.
 * Nothing when nothing waits.
 */
export default function NotificationStrips({
  strips,
  dismiss,
}: {
  strips: NotificationStrip[];
  dismiss: (form: FormData) => Promise<FormResult<"gone">>;
}) {
  if (strips.length === 0) return null;
  return (
    <ul className={styles.strips} aria-label={copy.label}>
      {strips.map((strip) => (
        <li key={strip.id}>
          <Strip
            tone={strip.tone}
            icon={false}
            action={
              <span className={styles.buttons}>
                <StaffLink className={buttonClass({ variant: "primary", size: "small", fit: true })} href={strip.href}>
                  {strip.action}
                </StaffLink>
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
              <Whose id={strip.id} yours={strip.yours} count={strip.count} people={strip.people} />
              {strip.title}
            </span>
            <span>{strip.detail}</span>
          </Strip>
        </li>
      ))}
    </ul>
  );
}
