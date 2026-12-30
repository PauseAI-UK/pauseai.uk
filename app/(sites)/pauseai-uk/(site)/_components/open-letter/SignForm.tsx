"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { BubbleBox } from "@/components/ui/Bubble";
import { Button } from "@/components/ui/Button";
import { Checkbox, Select, TextInput } from "@/components/ui/Controls";
import { Field, FieldError, FieldGroup, Hint, Label } from "@/components/ui/Field";
import HelpButton from "@/components/ui/HelpButton";
import Turnstile from "@/components/ui/Turnstile";
import { useSave } from "@/components/ui/useSave";
import type { OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { spamCheckCopy } from "@/lib/content/spam-check";
import {
  NAME_LENGTH,
  NO_COLLEGE,
  SIGN_LINK_DAYS,
  SIGNER_ROLES,
  type OpenLetter,
  type SigningAsked,
  type SigningFaults,
  type SigningInput,
} from "@/lib/open-letters/open-letters";
import card from "@/components/ui/Card.module.css";
import styles from "./OpenLetter.module.css";

const copy = openLetterCopy.form;
type Refusal = Exclude<SigningAsked, { ok: true }>;

/** What to say above the button; nothing for fields to fix, which each say so. */
function said(refusal: Refusal): string | null {
  if (refusal.reason === "invalid") return null;
  return refusal.reason === "not-sent" ? copy.failed : spamCheckCopy.refused[refusal.reason];
}

/**
 * An open letter's form, past the spam check when `turnstileSiteKey` is set.
 * `ask` sends it to the server, which checks it and emails a link; then the
 * form's place says to look for the email.
 */
export default function SignForm({
  name,
  letter,
  turnstileSiteKey,
  ask,
}: {
  name: OpenLetterName;
  letter: Pick<OpenLetter, "university" | "domains" | "emailExample" | "colleges">;
  turnstileSiteKey?: string;
  ask: (name: OpenLetterName, input: SigningInput) => Promise<SigningAsked>;
}) {
  const [typed, setTyped] = useState({ name: "", email: "", college: "", role: "" });
  const [showName, setShowName] = useState(false);
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState("");
  // Bumped after a refusal to remount Turnstile: its tokens are single use.
  const [round, setRound] = useState(0);
  const [refusal, setRefusal] = useState<Refusal>();
  const [sent, setSent] = useState<string>();
  const emailId = useId();
  const domainsId = useId();
  const thanks = useRef<HTMLHeadingElement>(null);
  const [send, sending, failed] = useSave(ask, {
    done: (result) => {
      if (result.ok) return setSent(result.sent);
      setRefusal(result);
      setToken("");
      setRound((n) => n + 1);
    },
  });
  // The button pressed has gone with the form, so what took its place is focused, for a screen reader to read from.
  useEffect(() => {
    if (sent) thanks.current!.focus();
  }, [sent]);

  if (sent) {
    return (
      <div className={`${card.card} ${styles.form}`}>
        <h2 ref={thanks} tabIndex={-1}>
          {openLetterCopy.sent.title}
        </h2>
        <p>{openLetterCopy.sent.body(sent, SIGN_LINK_DAYS)}</p>
      </div>
    );
  }

  const faults: SigningFaults = refusal?.reason === "invalid" ? refusal.fields : {};
  const field = (key: keyof typeof typed) => ({
    name: key,
    value: typed[key],
    required: true,
    "aria-invalid": Boolean(faults[key]),
    onChange: (e: { target: { value: string } }) => setTyped((was) => ({ ...was, [key]: e.target.value })),
  });
  const message = failed ? copy.failed : refusal && said(refusal);

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRefusal(undefined);
    const utmSource = new URLSearchParams(window.location.search).get("utm_source") ?? "";
    send(name, { ...typed, showName, consent, utmSource, turnstileToken: token });
  }

  return (
    <form className={`${card.card} ${styles.form}`} method="post" noValidate onSubmit={submit}>
      <h2>{copy.title}</h2>
      <Asked label={copy.name} fault={faults.name && copy.faults.name[faults.name]}>
        <TextInput {...field("name")} autoComplete="name" maxLength={NAME_LENGTH} />
      </Asked>
      <FieldGroup>
        <Label
          htmlFor={emailId}
          help={
            <HelpButton bubble={domainsId} name={copy.domainsHelp}>
              i
            </HelpButton>
          }
        >
          {copy.email(letter.university)}
        </Label>
        <BubbleBox id={domainsId}>{copy.domains(letter.domains)}</BubbleBox>
        <TextInput
          {...field("email")}
          id={emailId}
          type="email"
          autoComplete="email"
          placeholder={letter.emailExample}
        />
        <Hint>{copy.emailHint}</Hint>
        {faults.email && <FieldError announce="alert">{copy.faults.email[faults.email]}</FieldError>}
      </FieldGroup>
      <Asked label={copy.college} fault={faults.college && copy.faults.college[faults.college]}>
        <Select {...field("college")}>
          <option value="">{copy.chooseCollege}</option>
          {letter.colleges.map((college) => (
            <option key={college}>{college}</option>
          ))}
          <option value={NO_COLLEGE}>{copy.noCollege}</option>
        </Select>
      </Asked>
      <Asked label={copy.role} fault={faults.role && copy.faults.role[faults.role]}>
        <Select {...field("role")}>
          <option value="">{copy.chooseRole}</option>
          {SIGNER_ROLES.map((role) => (
            <option key={role} value={role}>
              {copy.roles[role]}
            </option>
          ))}
        </Select>
      </Asked>
      <Checkbox checked={showName} onChange={setShowName}>
        {copy.showName}
      </Checkbox>
      <Checkbox checked={consent} onChange={setConsent}>
        {copy.consent}
      </Checkbox>
      {turnstileSiteKey && <Turnstile key={round} siteKey={turnstileSiteKey} onToken={setToken} />}
      {message && <FieldError announce="alert">{message}</FieldError>}
      <Button type="submit" variant="primary" size="large" pending={sending}>
        {copy.submit}
      </Button>
      <p className={styles.small}>
        {copy.privacy} <Link href="/privacy">{copy.privacyLink}</Link>.
      </p>
    </form>
  );
}

/** One question: its label over its control, then what's wrong with the answer, if anything is. */
function Asked({ label, fault, children }: { label: string; fault?: string; children: ReactNode }) {
  return (
    <FieldGroup>
      <Field label={label}>{children}</Field>
      {fault && <FieldError announce="alert">{fault}</FieldError>}
    </FieldGroup>
  );
}
