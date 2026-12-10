"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { useState, type ReactNode } from "react";
import { Select, TextInput } from "@/components/ui/Controls";
import DatePicker from "@/components/ui/DatePicker";
import { FieldSet } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { today } from "@/lib/calendar-days";
import type { FormResult } from "@/lib/form-result";
import { MOST_AFTER_DAYS, type AfterWhat } from "@/lib/broadcasts/rolling";
import { ButtonTabs } from "../ui/Tabs";
import { Refusal, ResultForm } from "../ui/ResultForm";
import view from "../mailings/MailingView.module.css";
import writer from "../mailings/MailingWriter.module.css";
import own from "./Broadcasts.module.css";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

const copy = broadcastsCopy.broadcastPages.rolling;

/** How a broadcast goes, When's first choice: a tab each, once or rolling. */
export function HowItGoes({ rolling, onChange }: { rolling: boolean; onChange: (rolling: boolean) => void }) {
  return (
    <ButtonTabs
      label={copy.how}
      tabs={[
        { key: "once", label: copy.once },
        { key: "rolling", label: copy.name },
      ]}
      current={rolling ? "rolling" : "once"}
      onChange={(key) => onChange(key === "rolling")}
    />
  );
}

/**
 * "Each person", its days after as a box that takes whole numbers alone,
 * then the rest of its row (`children`). Anything but a digit never shows,
 * and a number over MOST_AFTER_DAYS is that; each number is a change. Left
 * empty, it has its last number back. `named` gives the box the name a form
 * posts it by, after-days, for a form that reads it there.
 */
function DaysField({
  days,
  onChange,
  named,
  children,
}: {
  days: number;
  onChange?: (days: number) => void;
  named?: boolean;
  children: ReactNode;
}) {
  const [typed, setTyped] = useState(String(days));
  const [kept, setKept] = useState(days);
  return (
    <FieldSet label={copy.eachPerson}>
      <span className={own.keepsTrying}>
        <span className={own.days}>
          <TextInput
            inputMode="numeric"
            name={named ? "after-days" : undefined}
            aria-label={copy.days}
            value={typed}
            onChange={(event) => {
              const digits = event.target.value.replace(/\D/g, "");
              if (digits === "") {
                setTyped("");
                return;
              }
              const n = Math.min(Number(digits), MOST_AFTER_DAYS);
              setTyped(String(n));
              setKept(n);
              onChange?.(n);
            }}
            onBlur={() => setTyped(String(kept))}
          />
        </span>
        {children}
      </span>
    </FieldSet>
  );
}

/**
 * A rolling broadcast's fields in When, side by side, each with its heading over it: it
 * goes to each person so many days after what they count from; and its last
 * day, none for `lastDay` null, which it can be: it goes on till staff
 * stop it. What they count from is a choice
 * of `offered` (afterChoices), and the one it has, if its filters no longer
 * offer it, so it shows. `events` names its Event filter's events.
 */
export function RollingRows({
  afterDays,
  afterWhat,
  lastDay,
  offered,
  events,
  onChange,
}: {
  afterDays: number;
  afterWhat: AfterWhat;
  lastDay: string | null;
  offered: AfterWhat[];
  events: string[];
  onChange: (changes: { afterDays?: number; afterWhat?: AfterWhat; lastDay?: string | null }) => void;
}) {
  const organisation = useOrganisation();
  const choices = offered.includes(afterWhat) ? offered : [afterWhat, ...offered];
  return (
    // Side by side, as a broadcast that goes once has its day and time.
    <div className={writer.when}>
      <DaysField days={afterDays} onChange={(days) => onChange({ afterDays: days })}>
        <span>{copy.daysAfter}</span>
        <span className={own.countsFrom}>
          <Select
            aria-label={copy.what}
            value={afterWhat}
            onChange={(event) => onChange({ afterWhat: event.target.value as AfterWhat })}
          >
            {choices.map((what) => (
              <option key={what} value={what}>
                {copy.after(what, events)}
              </option>
            ))}
          </Select>
        </span>
      </DaysField>
      <FieldSet label={copy.lastDay}>
        {/* In a row, so it's as wide as its day, not the card. */}
        <span className={own.keepsTrying}>
          <DatePicker
            aria-label={copy.lastDay}
            min={today(organisation.timeZone)}
            value={lastDay ?? ""}
            clearable
            none={copy.noLastDay}
            onChange={(day) => onChange({ lastDay: day || null })}
          />
        </span>
      </FieldSet>
    </div>
  );
}

/**
 * Change the times' form for a rolling broadcast, in its bubble: its days
 * after, which count for everyone it hasn't reached yet, and its last day,
 * one still to come, under headings as its draft had them; what they count from
 * stays. Refusals as ChangeTimesForm's.
 */
export function ChangeRollingForm({
  id,
  afterDays,
  afterWhat,
  lastDay,
  events,
  action,
}: {
  id: number;
  afterDays: number;
  afterWhat: AfterWhat;
  lastDay: string | null;
  events: string[];
  action: (form: FormData) => Promise<FormResult<"gone" | "too-soon">>;
}) {
  const organisation = useOrganisation();
  return (
    <ResultForm
      action={action}
      says={broadcastsCopy.broadcastPages.refusals.reschedule}
      atTop={["gone"]}
      className={view.changeTime}
    >
      <input type="hidden" name="id" value={id} />
      <DaysField days={afterDays} named>
        <span>
          {copy.daysAfter} {copy.after(afterWhat, events)}
        </span>
      </DaysField>
      <FieldSet label={copy.lastDay}>
        <DatePicker
          name="ends-on"
          aria-label={copy.lastDay}
          min={today(organisation.timeZone)}
          defaultValue={lastDay ?? ""}
          clearable
          none={copy.noLastDay}
        />
      </FieldSet>
      <Refusal />
      <SubmitButton variant="primary" size="small" fit>
        {broadcastsCopy.broadcastPages.saveTimes}
      </SubmitButton>
    </ResultForm>
  );
}
