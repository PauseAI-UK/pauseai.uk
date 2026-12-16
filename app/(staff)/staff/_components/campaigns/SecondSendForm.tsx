"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { useState } from "react";
import { Field, Hint } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import { addDays } from "@/lib/calendar-days";
import { earliestRun, notTooSoon, staffDayTime, type DayTime } from "@/lib/staff-time";
import Actions from "@/components/ui/Actions";
import { DueTimeFields, dueTime } from "../mailings/DueTime";
import Grid, { Card } from "../ui/Grid";
import { RefusedTextArea, Refusal, ResultForm } from "../ui/ResultForm";
import { campaignsCopy } from "./copy";

const copy = campaignsCopy.secondSend;

/** What a second send starts at with none set: the morning after the first time it could go, at 08:03. */
function firstChoice(earliest: DayTime): DayTime {
  return { day: addDays(earliest.day, 1), hour: 8, minute: 3 };
}

/**
 * A campaign's second send: the day, hour and minutes it goes, as a
 * mailing's time is chosen, never too soon, and the opening line the MP
 * reads above the letter quoted. Save goes back to the campaign's page; for
 * one already set, Remove the second send takes it away.
 */
export default function SecondSendForm({
  at,
  opening,
  save,
}: {
  at: Date | null;
  opening: string | null;
  save: (form: FormData) => Promise<FormResult<"no-opening" | "too-soon" | "gone">>;
}) {
  const organisation = useOrganisation();
  const earliest = staffDayTime(earliestRun(), organisation);
  const [picked, setPicked] = useState(() => (at ? dueTime(at, organisation) : firstChoice(earliest)));
  const when = notTooSoon(picked, earliest);
  return (
    <Grid>
      <Card span={3}>
        <ResultForm stack action={save} says={copy.refusals} atTop={["gone"]}>
          <p>{copy.intro}</p>
          <DueTimeFields
            day={when.day}
            hour={when.hour}
            minute={when.minute}
            named
            onChange={(day, time) => setPicked({ day, ...time! })}
          />
          <Field label={copy.opening}>
            <RefusedTextArea wrong={["no-opening"]} name="opening" rows={4} defaultValue={opening ?? ""} />
          </Field>
          <Hint>{copy.openingHint}</Hint>
          <Refusal />
          <Actions>
            <SubmitButton variant="primary">{copy.save}</SubmitButton>
            {at && (
              <SubmitButton variant="ghost" name="none" value="true">
                {copy.remove}
              </SubmitButton>
            )}
          </Actions>
        </ResultForm>
      </Card>
    </Grid>
  );
}
