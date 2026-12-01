import { buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { NotificationStrip } from "@/lib/email/notify.server";
import StaffLink from "../ui/StaffLink";
import Strip from "../ui/Strip";
import Waiting from "../ui/Waiting";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./NotificationStrips.module.css";
import { emailCopy } from "./copy";

const copy = emailCopy.notificationStrips;

/**
 * What waits on a page for someone, a strip each, in its tone: green for
 * news, amber for a to do, red for something broken. Each says whose it is
 * in the sidebar's pill, then what it is and how it clears, with its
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
              <Waiting whose={strip.whose} />
              {strip.title}
            </span>
            <span>{strip.detail}</span>
          </Strip>
        </li>
      ))}
    </ul>
  );
}
