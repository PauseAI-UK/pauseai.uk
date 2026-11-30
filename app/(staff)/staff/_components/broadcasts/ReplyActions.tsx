"use client";

import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import { listFor, unsubscribeTopics, type Topic } from "@/lib/supporters/contact-permissions";
import { UnsubscribeForm } from "../supporters/OptOutForm";
import { ReplyButton } from "../mailings/AnswerableReply";
import { Refusal, ResultForm } from "../ui/ResultForm";
import answerStyles from "../mailings/AnswerableReply.module.css";
import { supportersCopy } from "../supporters/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

const copy = broadcastsCopy.broadcastPages;
/** Each list's name, as the Consent filter says it. */
const listNames = supportersCopy.supporters.filters.lists;

/** Records what a reply is, by its form's `replyId` and `decision`: refused for one that isn't waiting any more. */
export type DealAction = (form: FormData) => Promise<FormResult<"gone">>;

/**
 * Nothing to do, for a message waiting for staff, a reply to a broadcast or
 * in the waiting room: it sends `fields`, which say which, to `action`,
 * refused, at the page's top, for one someone else has dealt with since, or
 * that's gone.
 */
export function NothingToDo({
  action,
  fields,
}: {
  action: (form: FormData) => Promise<FormResult<"gone">>;
  fields: Record<string, string>;
}) {
  return (
    <ResultForm action={action} says={copy.refusals.deal} atTop={["gone"]}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <SubmitButton variant="ghost" size="small" fit>
        {copy.replies.nothing}
      </SubmitButton>
      <Refusal />
    </ResultForm>
  );
}

/**
 * Under a reply waiting for staff: Reply, while its answer isn't open
 * (`write`), Follow up under our answer (`followUp`); Unsubscribe them, the form a supporter's
 * page has, for the list the email's unsubscribe link stops, from what it
 * went under (`topics`, unsubscribeTopics), or every bulk email,
 * or for a reply to a text (`text`), that list or every text,
 * at the address or number that replied, with no need to say how they told us, as
 * it's the reply; and beside it
 * Nothing to do, which one `answered` already has no need of. Each sends
 * the reply's ID and its decision (`deal`). One someone else has dealt
 * with since, or that's gone, is said at the page's top, as the page
 * catching up takes these buttons away. The answer is written at the foot
 * of the thread (AnswerableReply).
 */
export default function ReplyActions({
  replyId,
  topics,
  deal,
  answered = false,
  text = false,
  write,
  followUp = false,
}: {
  replyId: number;
  topics: Topic[];
  answered?: boolean;
  text?: boolean;
  write?: () => void;
  followUp?: boolean;
  deal: DealAction;
}) {
  return (
    <div className={answerStyles.actions}>
      <UnsubscribeForm
        id={`opt-out-${replyId}`}
        hidden={{ replyId: String(replyId) }}
        field="decision"
        options={[
          {
            value: "topics",
            label: (text ? copy.replies.topicsText : copy.replies.topics)(
              listNames[listFor(unsubscribeTopics(topics))],
            ),
          },
          { value: "bulk", label: text ? copy.replies.allTexts : copy.replies.bulk },
        ]}
        howKnown
        record={deal}
        says={copy.refusals.deal}
        atTop={["gone"]}
        spaced={false}
        end={text}
        before={write && <ReplyButton write={write} followUp={followUp} />}
        beside={!answered && <NothingToDo action={deal} fields={{ replyId: String(replyId), decision: "nothing" }} />}
      />
    </div>
  );
}
