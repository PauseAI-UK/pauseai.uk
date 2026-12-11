"use client";

import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Controls";
import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import { choiceValue, type OptOutChoice } from "@/lib/supporters/opt-out-choices";
import type { FilterOption } from "@/lib/staff-list-filters";
import { phoneWords } from "@/lib/phone";
import type { Country } from "@/lib/organisations";
import { useOrganisation } from "@/components/layout/Organisation";
import ChannelIcon from "@/components/ui/ChannelIcon";
import MenuSelect from "../ui/MenuSelect";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./OptOutForm.module.css";
import { supportersCopy } from "./copy";

const copy = supportersCopy.supporters.detail.permissions;
const words = copy.recordOptOut;

/**
 * What a choice is called, as the Consent filter names its lists: Updates and
 * Volunteering; events by email, Luma's own messages, as opting out takes them
 * off our Luma calendar; events by text, our texts to a number only inc.
 * Luma reaches, by that list's name on a person's page (copy.lumaOnly), as
 * the row above the menu has it; or every bulk email.
 */
function choiceName({ list, way }: OptOutChoice): string {
  if (list === "bulk") return words.bulk;
  if (list === "events") return way === "email" ? copy.luma.name : copy.lumaOnly.name;
  return supportersCopy.supporters.filters.lists[list === "newsletter" ? "updates" : "volunteering"];
}

/**
 * The choices as the menu shows them, as the Consent filter's menu does: under
 * each way's heading, its icon beside it, so email, texts and calls are apart;
 * each one a list, or every bulk email. The heading names the address or
 * number only where they have more than one by that way.
 */
function menuOptions(choices: OptOutChoice[], country: Country): FilterOption[] {
  const several = (way: OptOutChoice["way"]) =>
    new Set(choices.filter((one) => one.way === way).map((one) => one.address)).size > 1;
  return choices.map((choice) => {
    const way = supportersCopy.supporters.filters.ways[choice.way];
    const where = choice.way === "email" ? choice.address : phoneWords(choice.address, country);
    return {
      value: choiceValue(choice),
      label: choiceName(choice),
      group: { label: several(choice.way) ? `${way} · ${where}` : way, icon: <ChannelIcon channel={choice.way} /> },
    };
  });
}

/**
 * Unsubscribe them: a button, with `before` and `beside` either side of it, that opens the form:
 * what they opted out of, one of `options`, sent as `field` with `hidden`'s
 * fields; how they told us, typed, which must be, unless it's known
 * (`howKnown`); then Record opt-out and Cancel. Recording closes it, for the page
 * to show the opt-out, or says, if `record` answers that they were `already`,
 * they were opted out of it already. Refused, it stays open and says why
 * under its fields, in the feature's words for the reason (`says`), or at
 * the page's top for a reason in `atTop`, as any ResultForm does. `spaced`
 * sets it apart from what's above it.
 * `opened` shows it open to begin with, as the gallery does. A supporter's
 * page has it under their consents (OptOutForm), and a reply under its
 * words (ReplyActions).
 */
export function UnsubscribeForm<Reason extends string = never>({
  id,
  hidden,
  field,
  options,
  howKnown = false,
  record,
  says,
  atTop,
  before,
  beside,
  spaced = true,
  opened = false,
  end = false,
}: {
  id: string;
  hidden: Record<string, string>;
  field: string;
  options: FilterOption[];
  howKnown?: boolean;
  record: (form: FormData) => Promise<FormResult<Reason, { already?: boolean }>>;
  says: Record<Reason, string>;
  atTop?: readonly Reason[];
  before?: ReactNode;
  beside?: ReactNode;
  spaced?: boolean;
  opened?: boolean;
  /** Its buttons at the right, as under a text's reply, whose answer opens at the right. */
  end?: boolean;
}) {
  const [open, setOpen] = useState(opened);
  const [already, setAlready] = useState(false);
  // What's chosen and how they told us, so it can't be recorded till both are.
  const [choice, setChoice] = useState("");
  const [how, setHow] = useState("");
  const space = spaced ? styles.spaced : "";
  if (!open) {
    return (
      <div className={space}>
        <div className={end ? `${styles.buttons} ${styles.end}` : styles.buttons}>
          {before}
          <Button variant="ghost" size="small" fit type="button" onClick={() => setOpen(true)}>
            {words.open}
          </Button>
          {beside}
        </div>
        {already && <p className={`${styles.note} ${styles.already}`}>{words.already}</p>}
      </div>
    );
  }
  return (
    <ResultForm
      stack
      className={space}
      aria-label={words.open}
      action={record}
      says={says}
      atTop={atTop}
      done={(result) => {
        setAlready(result.already === true);
        setOpen(false);
        setChoice("");
        setHow("");
      }}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <MenuSelect
        id={id}
        name={field}
        label={words.what}
        placeholder={words.choose}
        options={options}
        onChange={setChoice}
      />
      {!howKnown && (
        <Field label={words.how}>
          <TextInput
            name="how"
            required
            placeholder={words.howPlaceholder}
            value={how}
            onChange={(event) => setHow(event.target.value)}
          />
        </Field>
      )}
      <Refusal />
      <p className={styles.note}>{words.global}</p>
      <div className={styles.buttons}>
        <SubmitButton variant="primary" size="small" fit disabled={!choice || (!howKnown && !how.trim())}>
          {words.record}
        </SubmitButton>
        <Button variant="ghost" size="small" fit type="button" onClick={() => setOpen(false)}>
          {words.cancel}
        </Button>
      </div>
    </ResultForm>
  );
}

/** What recording a supporter's opt-out answers (the supporters' recordOptOutNow): whether they were opted out of it already, or why it wasn't recorded. */
export type RecordOptOut = (form: FormData) => Promise<FormResult<"blank" | "gone", { already: boolean }>>;

/**
 * Unsubscribe them, under a supporter's consents: what they opted out of,
 * at which of their addresses or numbers, and how they told us. Nothing for
 * one with no address or number.
 */
export default function OptOutForm({
  supporterId,
  choices,
  record,
  opened = false,
}: {
  supporterId: number;
  choices: OptOutChoice[];
  record: RecordOptOut;
  opened?: boolean;
}) {
  const { country } = useOrganisation();
  if (choices.length === 0) return null;
  return (
    <UnsubscribeForm
      id={`opt-out-${supporterId}`}
      hidden={{ supporterId: String(supporterId) }}
      field="choice"
      options={menuOptions(choices, country)}
      record={record}
      says={words.refused}
      atTop={["gone"]}
      opened={opened}
    />
  );
}
