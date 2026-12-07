"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Checkbox, TextArea, TextInput } from "@/components/ui/Controls";
import { Field, FieldError, FieldGroup, FieldSet, Hint } from "@/components/ui/Field";
import { useSave } from "@/components/ui/useSave";
import type { NightsInvalid, NightsResult, OfferedNight } from "@/lib/conferences/pausecon-nights";
import { pauseConNightsCopy as copy } from "@/lib/content/pausecon-nights";
import { pauseConSignupCopy } from "@/lib/content/pausecon-signup";
import { m } from "../../_components/classes";
import styles from "./pausecon.module.css";

/** What the page shows in the form's place: the thanks once it's sent, or that the link was used or doesn't work. */
export type NightsAfter = "done" | "sent" | "broken";

/** The fields typed into. */
type Typed = { emergency: string; together: string; access: string };

/**
 * PauseCon London 2027's nights form, in one card, for someone whose bed
 * is approved, by the link `token` from their email: their emergency
 * contact, the nights they need, from `offered`, who they'd like to stay
 * with and any access needs, and the box confirming they'll come; under
 * it, the note on donating, with its link. `send` sends it to the server,
 * which checks it and says what's wrong under each answer. Once it's taken,
 * or the server finds the link used or no one's, `onAfter` says which.
 */
export default function NightsForm({
  token,
  offered,
  send,
  onAfter,
}: {
  token: string;
  offered: OfferedNight[];
  send: (input: unknown) => Promise<NightsResult>;
  onAfter: (after: NightsAfter) => void;
}) {
  const [nights, setNights] = useState<string[]>([]);
  const [typed, setTyped] = useState<Typed>({ emergency: "", together: "", access: "" });
  const [confirm, setConfirm] = useState(false);
  const [wrong, setWrong] = useState<NightsInvalid["fields"]>();
  const [save, sending, failed] = useSave(send, {
    done: (result) => {
      if (result.ok) return onAfter("done");
      if (result.reason === "invalid") return setWrong(result.fields);
      onAfter(result.reason === "sent" ? "sent" : "broken");
    },
  });
  const fields = wrong ?? {};

  /** What a typed field shows, and how it takes what's typed. */
  const field = (name: keyof Typed) => ({
    name,
    value: typed[name],
    "aria-invalid": Boolean(fields[name]),
    onChange: (e: { target: { value: string } }) => setTyped((was) => ({ ...was, [name]: e.target.value })),
  });

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setWrong(undefined);
    save({ token, nights, ...typed, confirm });
  }

  const optional = (label: string) => (
    <>
      {label} <span className={m("optional")}>{pauseConSignupCopy.about.optional}</span>
    </>
  );

  return (
    <form className={styles.form} method="post" noValidate onSubmit={submit}>
      <section className={m("signup")} aria-label={copy.title}>
        <FieldGroup>
          <Field label={copy.emergency.label}>
            <TextInput {...field("emergency")} type="text" required />
          </Field>
          <Hint>{copy.emergency.hint}</Hint>
          {fields.emergency && <FieldError>{copy.errors.emergency[fields.emergency]}</FieldError>}
        </FieldGroup>

        <FieldGroup>
          <FieldSet label={copy.nights.label}>
            <div className={styles.nights}>
              {offered.map(({ night, day, note }) => (
                <Checkbox
                  key={night}
                  name="nights"
                  value={night}
                  checked={nights.includes(night)}
                  boxed
                  onChange={(on) =>
                    setNights(offered.map((one) => one.night).filter((n) => (n === night ? on : nights.includes(n))))
                  }
                >
                  <span className={styles.night}>
                    <strong>{day}</strong>
                    {note && <span className={styles.nightNote}>{note}</span>}
                  </span>
                </Checkbox>
              ))}
            </div>
          </FieldSet>
          {fields.nights && <FieldError>{copy.errors.nights}</FieldError>}
        </FieldGroup>

        <FieldGroup>
          <Field label={optional(copy.together.label)}>
            <TextInput {...field("together")} type="text" />
          </Field>
          <Hint>{copy.together.hint}</Hint>
          {fields.together && <FieldError>{copy.errors.together}</FieldError>}
        </FieldGroup>

        <FieldGroup>
          <Field label={optional(copy.access.label)}>
            <TextArea {...field("access")} rows={3} />
          </Field>
          <Hint>{copy.access.hint}</Hint>
          {fields.access && <FieldError>{copy.errors.access}</FieldError>}
        </FieldGroup>

        <FieldGroup>
          <Checkbox checked={confirm} onChange={setConfirm}>
            {copy.confirm.label}
          </Checkbox>
          <Hint>
            {copy.confirm.hint}{" "}
            <a className={m("text-link")} href={`mailto:${copy.confirm.email}`}>
              {copy.confirm.email}
            </a>{" "}
            {copy.confirm.after}
          </Hint>
          {fields.confirm && <FieldError>{copy.errors.confirm}</FieldError>}
        </FieldGroup>
      </section>

      <section className={m("signup")} aria-label={copy.donate.title}>
        <h2 className={m("subheading")}>{copy.donate.title}</h2>
        <p>
          {copy.donate.body}{" "}
          <Link className={m("text-link")} href="/donate">
            {copy.donate.link}
          </Link>
          .
        </p>
      </section>

      <div className={styles.send}>
        <div className={m("signup-error")} role="alert" hidden={!failed && !wrong}>
          {failed && <p>{copy.errors.failed}</p>}
          {wrong && <p>{copy.errors.fix}</p>}
        </div>
        <button className={m("btn signup-submit")} type="submit" disabled={sending}>
          {sending ? copy.submitting : copy.submit}
        </button>
      </div>
    </form>
  );
}
