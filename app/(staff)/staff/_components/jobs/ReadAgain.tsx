import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { ReadAgain as Outcome } from "@/lib/jobs/inbox-notifications.server";
import { lettersCopy } from "@/lib/letters/copy";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./ReadAgain.module.css";

const words = lettersCopy.lettersInbox.readAgain;

/** Read again's action, which says what reading made of an email it didn't relay. */
export type ReadAgainAction = (form: FormData) => Promise<FormResult<Exclude<Outcome, "relayed">>>;

/**
 * Read again, after the link in Gmail of an email the letters inbox didn't
 * understand: reads it again (`action`), and says under the button what
 * reading made of it, unless it relayed it, when its line goes as the page
 * shows afresh. That it's gone since the page loaded is said at the top.
 */
export default function ReadAgain({ message, action }: { message: string; action: ReadAgainAction }) {
  return (
    <ResultForm action={action} says={words.refusals} atTop={["gone"]} className={styles.form}>
      <input type="hidden" name="message" value={message} />
      <SubmitButton variant="primary" size="small" fit>
        {words.button}
      </SubmitButton>
      <Refusal />
    </ResultForm>
  );
}
