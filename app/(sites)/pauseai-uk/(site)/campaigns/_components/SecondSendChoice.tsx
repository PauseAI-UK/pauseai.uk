"use client";

import { RadioChoice } from "@/components/ui/Controls";
import { FieldSet, Hint } from "@/components/ui/Field";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { secondSendWhen } from "@/lib/campaigns/second-send";
import styles from "./SecondSendChoice.module.css";

const words = copy.preview.secondSend;

/**
 * On Check your letter, for a campaign whose second send is offered
 * (offersSecondSend): send the letter now and again then, picked to start
 * with, or just now.
 */
export default function SecondSendChoice({
  at,
  twice,
  onChange,
}: {
  /** When the second send goes: an ISO time. */
  at: string;
  twice: boolean;
  onChange: (twice: boolean) => void;
}) {
  const { day, time } = secondSendWhen(at);
  return (
    <FieldSet label={words.legend}>
      <div className={styles.choices}>
        <RadioChoice name="second-send" value="twice" checked={twice} onChange={() => onChange(true)}>
          {words.twice(day, time)}
        </RadioChoice>
        <RadioChoice name="second-send" value="once" checked={!twice} onChange={() => onChange(false)}>
          {words.once}
        </RadioChoice>
      </div>
      <Hint>{words.why(day, time)}</Hint>
    </FieldSet>
  );
}
