"use client";

import Marked from "@/components/ui/Marked";
import { unmarked } from "@/lib/marked";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { Checkbox, Segmented, TextArea, TextInput } from "@/components/ui/Controls";
import { Field, FieldError, FieldGroup, FieldSet, Hint, Label } from "@/components/ui/Field";
import Numbered from "@/components/ui/Numbered";
import Turnstile from "@/components/ui/Turnstile";
import { useSave } from "@/components/ui/useSave";
import type { FormFill } from "@/lib/campaigns/form-fill";
import {
  PAUSECON_DAYS,
  type PauseConDay,
  type PauseConInvalid,
  type PauseConSignupResult,
} from "@/lib/conferences/pausecon-uk-2027";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { MARCH_PATH } from "@/lib/content/pauseai-uk/redirect-addresses";
import { displayPostcode } from "@/lib/postcodes";
import { spamCheckCopy } from "@/lib/content/spam-check";
import { m } from "../../../../_components/classes";
import DateBlock from "./DateBlock";
import { byDate } from "./days";
import {
  clearSignUpDraft,
  readSignUpDraft,
  saveSignUpDraft,
  TYPED_FIELDS,
  type Choice,
  type TypedField,
} from "./draft.client";
import styles from "./pausecon.module.css";

/** Nothing typed yet, in any field. */
const NOTHING_TYPED = Object.fromEntries(TYPED_FIELDS.map((field) => [field, ""])) as Record<TypedField, string>;

const YES_NO: { value: Choice; label: string }[] = [
  { value: "yes", label: copy.events.yes },
  { value: "no", label: copy.events.no },
];

/** The events by the date they're on, so Sunday's two sit together beside it. */
const DATES = byDate(PAUSECON_DAYS, (day) => day);

/** The form's parts, in the order they're shown. */
const PARTS = ["events", "about", "lobby", "more", "taking", "march"] as const;

/** A sign-up that went through, as the route answers it. */
export type PauseConSignedUp = Extract<PauseConSignupResult, { ok: true }>;

type Refusal = Exclude<PauseConSignupResult, { ok: true } | { reason: "already" }>;

/** What to say above the button when the form wasn't taken: something to fix above, or why it couldn't be sent. */
function said(refusal: Refusal): string {
  if (refusal.reason === "invalid") return copy.errors.fix;
  if (refusal.reason === "not-open") return copy.notOpen;
  return spamCheckCopy.refused[refusal.reason];
}

/**
 * PauseCon UK 2027's sign-up form, a card for each part: the days and
 * a bed; who they are; for someone who ticks the lobby, whether they live
 * in the UK, and if so their postcode and address; for someone who asks for a bed, the questions about them;
 * taking part, with the code of conduct to agree to; and Yes or No to the march, neither chosen at first,
 * above the button. What's filled in is kept in the tab as it goes
 * (./draft.client.ts), and found again after a reload or a look at another
 * page, until the form is sent. `signUp` sends it to the server, which checks it and says what's
 * wrong under each answer. Once it's taken, `onSignedUp` gets each day and
 * what became of it, and for someone coming to the lobby who lives in the
 * UK, their name, address, postcode and email; `onAlready` is called for an email that has signed up
 * before. Past the spam check when `turnstileSiteKey` is set. Not
 * `bedsOpen`, once accommodation has closed, No is chosen for a bed and Yes
 * can't be, with a line saying it's too late to book.
 */
export default function SignUpForm({
  bedsOpen,
  turnstileSiteKey,
  signUp,
  onSignedUp,
  onAlready,
}: {
  bedsOpen: boolean;
  turnstileSiteKey?: string;
  signUp: (input: unknown) => Promise<PauseConSignupResult>;
  onSignedUp: (result: PauseConSignedUp, constituent?: FormFill) => void;
  onAlready: () => void;
}) {
  const [days, setDays] = useState<PauseConDay[]>([]);
  const [bed, setBed] = useState<Choice>(bedsOpen ? "" : "no");
  const [uk, setUk] = useState<Choice>("");
  const [adult, setAdult] = useState<Choice>("");
  const [conduct, setConduct] = useState(false);
  const [march, setMarch] = useState<Choice>("");
  const [consent, setConsent] = useState(false);
  const [typed, setTyped] = useState(NOTHING_TYPED);
  // Whether what the tab kept of the form has been read: only then is the form kept again, as it changes.
  const [read, setRead] = useState(false);
  const [token, setToken] = useState("");
  // Bumped after a refusal to remount Turnstile: its tokens are single use.
  const [round, setRound] = useState(0);
  const [refusal, setRefusal] = useState<Refusal>();
  // A constituent's name, address, postcode and email as they sent them, for the lobby's campaign to be opened with.
  const sentConstituent = useRef<FormFill>(undefined);
  const [send, sending, failed] = useSave(signUp, {
    done: (result) => {
      // Sent, or sent before: nothing more to keep of it.
      if (result.ok || result.reason === "already") clearSignUpDraft();
      if (result.ok) return onSignedUp(result, sentConstituent.current);
      if (result.reason === "already") return onAlready();
      setRefusal(result);
      setToken("");
      setRound((n) => n + 1);
    },
  });

  // The form as the tab kept it, from before a reload or a look at another page: read after the page loads, as
  // the server can't see sessionStorage.
  useEffect(() => {
    const kept = readSignUpDraft();
    if (kept) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- once, on load, from sessionStorage, which the server never sees
      setDays(PAUSECON_DAYS.filter((day) => kept.days.includes(day)));
      if (bedsOpen) setBed(kept.bed);
      setUk(kept.uk);
      setAdult(kept.adult);
      setConduct(kept.conduct);
      setMarch(kept.march);
      setConsent(kept.consent);
      setTyped({ ...NOTHING_TYPED, ...kept.typed });
    }
    setRead(true);
  }, [bedsOpen]);

  // Kept as it's filled in.
  useEffect(() => {
    if (read) saveSignUpDraft({ days, bed, uk, adult, conduct, march, consent, typed });
  }, [read, days, bed, uk, adult, conduct, march, consent, typed]);

  /** What a typed field shows, and how it takes what's typed. */
  const field = (name: TypedField) => ({
    name,
    value: typed[name],
    onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setTyped((was) => ({ ...was, [name]: e.target.value })),
  });

  const wrong: PauseConInvalid["fields"] = refusal?.reason === "invalid" ? refusal.fields : {};
  // The questions about them are for a bed.
  const asked = bed === "yes";
  // Their postcode and address are for someone coming to the lobby who lives in the UK.
  const constituent = days.includes("lobby") && uk === "yes";
  // Said as soon as they choose No, which is also what the server refuses.
  const under18 = adult === "no";
  // The parts shown, in their order, each numbered by its place among them: the numbers run on, whichever show.
  const shown = { events: true, about: true, lobby: days.includes("lobby"), more: asked, taking: true, march: true };
  const number = (part: keyof typeof shown) => PARTS.filter((one) => shown[one]).indexOf(part) + 1;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRefusal(undefined);
    sentConstituent.current = constituent
      ? {
          name: typed.name.trim(),
          address: typed.address.trim(),
          postcode: displayPostcode(typed.postcode.trim()),
          email: typed.email.trim(),
        }
      : undefined;
    send({
      days,
      bed,
      uk,
      ...typed,
      // Asked only of those who tick the lobby and live in the UK: what was typed there before isn't sent.
      ...(!constituent && { postcode: "", address: "" }),
      conduct,
      adult,
      march,
      consent,
      utmSource: new URLSearchParams(window.location.search).get("utm_source") ?? "",
      turnstileToken: token,
    });
  }

  /** A question answered in a few paragraphs, with what's wrong with the answer under it. */
  const long = (name: "involved" | "concerned" | "why") => (
    <FieldGroup>
      <Field label={copy.more[name]}>
        <TextArea {...field(name)} rows={3} required aria-invalid={Boolean(wrong[name])} />
      </Field>
      {wrong[name] && <FieldError>{copy.errors.answer[wrong[name]]}</FieldError>}
    </FieldGroup>
  );

  return (
    <form className={styles.form} method="post" noValidate onSubmit={submit}>
      <Part n={number("events")} title={copy.events.title}>
        <FieldGroup>
          <FieldSet label={copy.events.days}>
            <div className={styles.dates}>
              {DATES.map(({ when, items: events }) => (
                <div key={when} className={styles.date} role="group" aria-label={when}>
                  {events.length > 1 && <DateBlock when={when} />}
                  <div className={styles.dateEvents}>
                    {events.map((day) => (
                      <DaySwitch
                        key={day}
                        day={day}
                        date={events.length === 1}
                        on={days.includes(day)}
                        onChange={(on) => setDays(PAUSECON_DAYS.filter((d) => (d === day ? on : days.includes(d))))}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </FieldSet>
          {wrong.days && <FieldError>{copy.errors.days}</FieldError>}
        </FieldGroup>

        <YesNo
          big
          label={copy.events.bed}
          hint={bedsOpen ? copy.events.bedHint : copy.events.bedClosed}
          value={bed}
          onChange={setBed}
          fixed={!bedsOpen}
        >
          {wrong.bed && <FieldError>{copy.errors.bed[wrong.bed]}</FieldError>}
        </YesNo>
      </Part>

      <Part n={number("about")} title={copy.about.title}>
        <FieldGroup>
          <Field label={copy.about.name}>
            <TextInput {...field("name")} type="text" autoComplete="name" required aria-invalid={Boolean(wrong.name)} />
          </Field>
          {wrong.name && <FieldError>{copy.errors.name[wrong.name]}</FieldError>}
        </FieldGroup>

        <FieldGroup>
          <Field label={copy.about.email}>
            <TextInput
              {...field("email")}
              type="email"
              autoComplete="email"
              required
              aria-invalid={Boolean(wrong.email)}
            />
          </Field>
          <Hint>{copy.about.emailHint}</Hint>
          {wrong.email && <FieldError>{copy.errors.email[wrong.email]}</FieldError>}
        </FieldGroup>

        <FieldGroup>
          <Field label={copy.about.phone}>
            <TextInput {...field("phone")} type="tel" autoComplete="tel" required aria-invalid={Boolean(wrong.phone)} />
          </Field>
          <Hint>{copy.about.phoneHint}</Hint>
          {wrong.phone && <FieldError>{copy.errors.phone[wrong.phone]}</FieldError>}
        </FieldGroup>

        <div className={styles.consent}>
          <Checkbox checked={consent} onChange={setConsent}>
            {copy.consent}
          </Checkbox>
        </div>
      </Part>

      {days.includes("lobby") && (
        <Part n={number("lobby")} title={copy.lobby.title} intro={copy.lobby.intro}>
          <YesNo label={copy.lobby.uk} value={uk} onChange={setUk}>
            {wrong.uk && uk === "" && <FieldError>{copy.errors.uk}</FieldError>}
          </YesNo>

          {uk === "yes" && (
            <>
              <FieldGroup>
                <Field label={copy.lobby.postcode}>
                  <TextInput
                    {...field("postcode")}
                    type="text"
                    autoComplete="postal-code"
                    required
                    aria-invalid={Boolean(wrong.postcode)}
                  />
                </Field>
                {wrong.postcode && <FieldError>{copy.errors.postcode[wrong.postcode]}</FieldError>}
              </FieldGroup>

              <FieldGroup>
                <Field label={copy.lobby.address}>
                  <TextInput
                    {...field("address")}
                    type="text"
                    autoComplete="address-line1"
                    required
                    aria-invalid={Boolean(wrong.address)}
                  />
                </Field>
                {wrong.address && <FieldError>{copy.errors.address[wrong.address]}</FieldError>}
              </FieldGroup>
            </>
          )}
        </Part>
      )}

      {asked && (
        <Part n={number("more")} title={copy.more.title} intro={copy.more.intro}>
          <YesNo label={copy.more.adult} value={adult} onChange={setAdult}>
            {under18 && <FieldError announce="alert">{copy.more.under18}</FieldError>}
            {wrong.adult === "missing" && adult === "" && <FieldError>{copy.errors.adult}</FieldError>}
          </YesNo>

          {long("involved")}
          {long("concerned")}
          {long("why")}
        </Part>
      )}

      <Part n={number("taking")} title={copy.taking.title}>
        <FieldGroup>
          <Field
            label={
              <>
                {copy.about.access} <span className={m("optional")}>{copy.about.optional}</span>
              </>
            }
          >
            <TextArea {...field("access")} rows={3} aria-invalid={Boolean(wrong.access)} />
          </Field>
          <Hint>{copy.about.accessHint}</Hint>
          {wrong.access && <FieldError>{copy.errors.access}</FieldError>}
        </FieldGroup>

        <div className={styles.notes}>
          {copy.about.notes.map((note) => (
            <p key={note}>
              <Marked words={note} />
            </p>
          ))}
        </div>

        <FieldGroup>
          <Checkbox checked={conduct} onChange={setConduct}>
            <Marked
              words={copy.about.conduct}
              parts={{
                conduct: (words) => (
                  <a className={m("text-link")} href={copy.about.conductUrl} target="_blank" rel="noreferrer">
                    {words}
                  </a>
                ),
              }}
            />
          </Checkbox>
          {wrong.conduct && <FieldError>{copy.errors.conduct}</FieldError>}
        </FieldGroup>
      </Part>

      <Part n={number("march")} title={copy.march.title}>
        <YesNo
          big
          hint={copy.march.hint}
          label={unmarked(copy.march.question)}
          words={
            <Marked
              words={copy.march.question}
              parts={{
                march: (words) => (
                  <Link className={m("text-link")} href={MARCH_PATH} target="_blank">
                    {words}
                  </Link>
                ),
              }}
            />
          }
          value={march}
          onChange={setMarch}
        >
          {wrong.march && march === "" && <FieldError>{copy.errors.march}</FieldError>}
        </YesNo>
      </Part>

      <div className={styles.send}>
        {turnstileSiteKey && <Turnstile key={round} siteKey={turnstileSiteKey} onToken={setToken} />}

        <div className={m("signup-error")} role="alert" hidden={!failed && !refusal}>
          {failed && <p>{copy.errors.failed}</p>}
          {refusal && <p>{said(refusal)}</p>}
        </div>

        <button className={m("btn signup-submit")} type="submit" disabled={sending}>
          {sending ? copy.submitting : copy.submit}
        </button>

        <p className={m("signup-privacy")}>
          {copy.privacy}{" "}
          <Link className={m("inline-link")} href="/privacy">
            {copy.privacyLink}
          </Link>
          .
        </p>
      </div>
    </form>
  );
}

/**
 * A part of the form, a white card of its own with its number and title:
 * the parts sit one under another on the page, so each is set apart the
 * same way, whichever of them a person's answers bring. `intro` says why
 * it asks.
 */
function Part({ n, title, intro, children }: { n: number; title: string; intro?: string; children: ReactNode }) {
  return (
    <section className={m("signup")} aria-label={title}>
      <h2 className={m("subheading")}>
        <Numbered n={n}>{title}</Numbered>
      </h2>
      {intro && <p className={m("hint")}>{intro}</p>}
      {children}
    </section>
  );
}

/**
 * An event to come to, a row to press anywhere: its name, in bold, over its
 * times and what happens, and a switch at its end, on while they're coming.
 * `date`, the row starts with its date, for the one event of a day, so the
 * whole of the day's row is pressed; a day with two has its date beside
 * them both, and a row each.
 */
function DaySwitch({
  day,
  date,
  on,
  onChange,
}: {
  day: PauseConDay;
  date: boolean;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const { name, when, times, what } = copy.events.day[day];
  return (
    <button type="button" role="switch" aria-checked={on} className={styles.day} onClick={() => onChange(!on)}>
      {date && <DateBlock when={when} />}
      <span className={styles.dayWords}>
        <span className={styles.dayName}>{name}</span>
        <span className={styles.dayWhat}>
          {times} · {what}
        </span>
      </span>
      <span className={styles.switch} />
    </button>
  );
}

/**
 * A question answered yes or no, a pair of buttons under its words and
 * `hint`, with what's wrong under them. `words`, the question as shown, with
 * a link in it, `label` being its plain text, which names the buttons. `big`, the two are large and side by
 * side, each half the form's width, for a question that stands with the
 * events' rows; and `fixed`, the answer chosen can't be changed.
 */
function YesNo({
  label,
  words,
  hint,
  value,
  onChange,
  big = false,
  fixed = false,
  children,
}: {
  label: string;
  words?: ReactNode;
  hint?: string;
  value: Choice;
  onChange: (value: Choice) => void;
  big?: boolean;
  fixed?: boolean;
  children: ReactNode;
}) {
  return (
    <FieldGroup>
      <Label>{words ?? label}</Label>
      {hint && <p className={`${m("hint")} ${styles.under}`}>{hint}</p>}
      {big ? (
        <div className={styles.choices} role="radiogroup" aria-label={label}>
          {YES_NO.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={option.value === value}
              className={styles.choice}
              disabled={fixed}
              onClick={() => onChange(option.value)}
            >
              <span className={styles.choiceMark} />
              {option.label}
            </button>
          ))}
        </div>
      ) : (
        <Segmented label={label} options={YES_NO} value={value} onChange={onChange} disabled={fixed} />
      )}
      {children}
    </FieldGroup>
  );
}
