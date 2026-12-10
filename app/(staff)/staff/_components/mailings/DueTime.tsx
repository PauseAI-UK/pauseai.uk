"use client";

import type { Organisation } from "@/lib/organisations";
import { useOrganisation } from "@/components/layout/Organisation";
import { useEffect, useReducer, useState } from "react";
import { Select } from "@/components/ui/Controls";
import DatePicker from "@/components/ui/DatePicker";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import styles from "./DueTime.module.css";
import { earliestRun, staffDayTime, notTooSoon, sendsAt, SENDING, type DayTime } from "@/lib/staff-time";
import { Refusal, ResultForm } from "../ui/ResultForm";
import { mailingsCopy } from "./copy";

const copy = mailingsCopy.mailingPages;

/** How often a time picker checks the time it shows hasn't become too soon. */
export const CHECK_EVERY = 30_000;

const twoDigits = (n: number) => String(n).padStart(2, "0");

/**
 * The hours a mailing can be due in, in the organisation's zone: 06 to 23, as staff send in
 * the day, though the sending runs all night. `hour`, if it's outside
 * those, as a time moved on to the first it can go at can be, is offered
 * too, so the picker shows it.
 */
function dayHours(hour: number | null): number[] {
  const hours = Array.from({ length: 18 }, (_, i) => i + 6);
  return hour === null || hours.includes(hour) ? hours : [hour, ...hours];
}

/**
 * When a mailing goes, as its time: the run of the sending a time picks, in
 * the organisation's zone, so one due at a time the sending doesn't run at, such as on the
 * hour, shows as the run it goes on.
 */
export function dueTime(dueAt: Date, organisation: Organisation): DayTime {
  return staffDayTime(sendsAt(dueAt), organisation);
}

/**
 * A mailing's day, hour and minutes, in the organisation's zone: the runs of the sending,
 * never too soon. No day before the first it can go, and on that day the
 * hours and minutes too soon can't be chosen; a change that would make it
 * too soon moves it on to the first it can go at. With no hour yet, the
 * hour says Choose. `named` gives the controls the names a form posts them
 * by: day, hour and minute.
 */
export function DueTimeFields({
  day,
  hour,
  minute,
  onChange,
  named,
  dayClass,
  hourClass,
}: {
  day: string;
  hour: number | null;
  minute: number;
  onChange: (day: string, time: { hour: number; minute: number } | null) => void;
  named?: boolean;
  dayClass?: string;
  hourClass?: string;
}) {
  const organisation = useOrganisation();
  const earliest = staffDayTime(earliestRun(), organisation);
  const change = (to: { day: string; hour: number; minute: number }) => {
    const time = notTooSoon(to, earliest);
    onChange(time.day, { hour: time.hour, minute: time.minute });
  };
  const firstDay = day === earliest.day;
  return (
    <>
      <Field label={copy.day} className={dayClass}>
        <DatePicker
          name={named ? "day" : undefined}
          min={earliest.day}
          value={day}
          onChange={(picked) => (hour === null ? onChange(picked, null) : change({ day: picked, hour, minute }))}
        />
      </Field>
      {/* The hour and its minutes side by side, as a time reads. */}
      <div className={styles.time}>
        <Field label={copy.hour} className={hourClass}>
          <Select
            name={named ? "hour" : undefined}
            value={hour ?? ""}
            onChange={(event) => change({ day, hour: Number(event.target.value), minute })}
          >
            {hour === null && (
              <option value="" disabled>
                {copy.choose}
              </option>
            )}
            {dayHours(hour).map((h) => (
              // On the first day it can go, the hours too soon can't be chosen.
              <option key={h} value={h} disabled={firstDay && h < earliest.hour}>
                {twoDigits(h)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={copy.minutes} className={hourClass}>
          <Select
            name={named ? "minute" : undefined}
            value={minute}
            // Chosen with its hour, not before.
            disabled={hour === null}
            onChange={(event) => change({ day, hour: hour!, minute: Number(event.target.value) })}
          >
            {SENDING.minutes.map((m) => (
              // In the first hour it can go, the minutes too soon can't be chosen.
              <option key={m} value={m} disabled={firstDay && hour === earliest.hour && m < earliest.minute}>
                :{twoDigits(m)}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </>
  );
}

/**
 * Change the time's form: a scheduled mailing's day, hour and minutes,
 * starting at when it goes, or the first time it can go at once that's too
 * soon, as it becomes while the form is open. A time that has passed by the
 * time it's sent is said under the fields; a mailing no longer scheduled, at
 * the page's top.
 */
export function ChangeTimeForm({
  id,
  dueAt,
  action,
  className,
}: {
  id: number;
  dueAt: Date;
  action: (form: FormData) => Promise<FormResult<"too-soon" | "gone">>;
  className?: string;
}) {
  const organisation = useOrganisation();
  const [picked, setPicked] = useState(() => dueTime(dueAt, organisation));
  // Each check draws it again, so a time that's become too soon moves on.
  const [, check] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const timer = setInterval(check, CHECK_EVERY);
    return () => clearInterval(timer);
  }, []);
  const when = notTooSoon(picked, staffDayTime(earliestRun(), organisation));
  return (
    <ResultForm action={action} says={mailingsCopy.refusals.reschedule} atTop={["gone"]} className={className}>
      <input type="hidden" name="id" value={id} />
      <DueTimeFields
        day={when.day}
        hour={when.hour}
        minute={when.minute}
        named
        onChange={(day, time) => setPicked({ day, ...time! })}
      />
      <Refusal />
      <SubmitButton variant="primary" size="small" fit>
        {copy.saveTime}
      </SubmitButton>
    </ResultForm>
  );
}
