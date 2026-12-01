import { buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { NotificationStrip } from "@/lib/email/notify.server";
import StaffLink from "../ui/StaffLink";
import Strip from "../ui/Strip";
import Badge from "../ui/Badge";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./NotificationStrips.module.css";
import { emailCopy } from "./copy";

const copy = emailCopy.notificationStrips;

/**
 * Whose a strip is, in the sidebar count's colour, orange if it's yours:
 * how many things it counts, if more than one, then the first it's for,
 * "You" if that's you, or Anyone, with … when there are more. Hovering
 * lists everyone, each with why they watch it.
 */
function Whose({ yours, count, people }: Pick<NotificationStrip, "yours" | "count" | "people">) {
  const words = copy.whose;
  const name = (person: NotificationStrip["people"][number]) => (person.you ? words.you : person.name);
  const first = people[0] ? name(people[0]) : words.anyone;
  const everyone = words.everyone(
    count,
    people.map((person) => words.person(name(person), person.why ? emailCopy.watching.why[person.why] : undefined)),
  );
  return (
    <span title={everyone}>
      <Badge tone={yours ? "orange" : "grey"} label={everyone}>
        {count > 1 && `${count} `}
        {first}
        {people.length > 1 && words.more}
      </Badge>
    </span>
  );
}

/**
 * What waits on a page for someone, a strip each, in its tone: green for
 * news, amber for a to do, red for something broken. Each says whose it is
 * in a pill (Whose), then what it is and how it clears, with its
 * button; news has Dismiss too (`dismiss`), which ends it for everyone.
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
              <Whose yours={strip.yours} count={strip.count} people={strip.people} />
              {strip.title}
            </span>
            <span>{strip.detail}</span>
          </Strip>
        </li>
      ))}
    </ul>
  );
}
