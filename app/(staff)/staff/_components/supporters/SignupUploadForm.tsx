"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { useMemo, useState, type DragEvent } from "react";
import { FileInput, Select, TextInput } from "@/components/ui/Controls";
import DatePicker from "@/components/ui/DatePicker";
import { Field, FieldSet } from "@/components/ui/Field";
import LinkButton from "@/components/ui/LinkButton";
import Required from "@/components/ui/Required";
import Table from "@/components/ui/Table";
import Tag from "@/components/ui/Tag";
import type { SignupEventChoice } from "@/lib/supporters/signup-uploads.server";
import {
  MAX_SIGNUP_FILE_BYTES,
  SIGNUP_KIND,
  readSignupFile,
  signupEventColumns,
  signupFileText,
  type SignupFileRead,
  type SignupKind,
  type SignupUploadInput,
} from "@/lib/supporters/signup-csv";
import { staffDate } from "@/lib/staff-time";
import SignupKindChoice from "./SignupKindChoice";
import SignupUploadHelp, { SignupColumnNames, signupFieldLabel } from "./SignupUploadHelp";
import type { Organisation } from "@/lib/organisations";
import SignupUploadPreview, { type SignupUploadActions } from "./SignupUploadPreview";
import Choices from "../ui/Choices";
import ExternalLink from "../ui/ExternalLink";
import Grid, { Card } from "../ui/Grid";
import Numbered from "@/components/ui/Numbered";
import Strip from "../ui/Strip";
import When from "../ui/When";
import styles from "./SignupUpload.module.css";
import { supportersCopy } from "./copy";

const copy = supportersCopy.signupUpload;

/** Files a spreadsheet saves that aren't text, which would otherwise read as nonsense. */
const NOT_CSV = /\.(xlsx?|ods|numbers|pdf)$/i;

/** Why a file can't be read, in words, naming its columns as `organisation` does. */
function refusedWords(read: Exclude<SignupFileRead, { ok: true }>, organisation: Organisation): string {
  if (read.reason === "empty") return copy.refused.empty;
  if (read.reason === "clash") {
    return copy.refused.clash(signupFieldLabel(read.field, organisation), read.headings.join(", "));
  }
  return copy.refused.missing(signupFieldLabel(read.missing, organisation), read.headings.join(", "));
}

type Chosen = { name: string; text: string };

/** What stops the import while each kind's note is blank: where the forms were collected, the group's name or the list's description. */
const NOTE_MISSING: Record<SignupKind, string> = {
  paper: copy.preview.blockers.note,
  whatsapp: copy.preview.blockers.group,
  bulk: copy.preview.blockers.bulk,
};

/**
 * Uploading sign-ups, in numbered steps always shown. For paper, five: what
 * they are, of the `kinds` the organisation offers; the date and note; the
 * file, beside what it should look like, and once read, what each of its
 * columns will do; an event; and what importing will do, worked out as soon
 * as there's enough to go on, with the button that does it. A bulk upload
 * has the same in its own words, but no event. A WhatsApp group has its name
 * in place of the date and note, and no event. With one kind, it's chosen
 * already.
 * The file is read in the browser, and sent to the server only to preview
 * and import it.
 */
export default function SignupUploadForm({
  kinds,
  ...props
}: {
  kinds: readonly SignupKind[];
  events: SignupEventChoice[];
  today: string;
  actions: SignupUploadActions;
}) {
  const [kind, setKind] = useState<SignupKind | null>(kinds.length === 1 ? kinds[0] : null);
  // Even, so the file's card and what it needs are as tall as each other; every other card has a row to itself.
  return (
    <Grid even>
      <Card span={6} title={<Numbered n={1}>{copy.kind.label}</Numbered>} id="upload-kind">
        <SignupKindChoice kinds={kinds} value={kind} onChange={setKind} />
      </Card>
      {kind && <SignupSteps kind={kind} {...props} />}
    </Grid>
  );
}

/** The steps after the kind, as that kind has them. Choosing the other kind keeps what's in them but the file and the event column. */
function SignupSteps({
  kind,
  events,
  today,
  actions,
}: {
  kind: SignupKind;
  events: SignupEventChoice[];
  today: string;
  actions: SignupUploadActions;
}) {
  const organisation = useOrganisation();
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [eventId, setEventId] = useState("");
  // The event column, kept with the kind it was chosen under: choosing the other kind clears it, and the file, which
  // was chosen for the other kind, for good, as React adjusts state when a prop changes.
  const [picked, setPicked] = useState({ kind, column: "" });
  if (picked.kind !== kind) {
    setPicked({ kind, column: "" });
    setChosen(null);
    setFileError(null);
  }
  const column = picked.kind === kind ? picked.column : "";
  const setColumn = (heading: string) => setPicked({ kind, column: heading });
  const [signedOn, setSignedOn] = useState(today);
  const [note, setNote] = useState("");
  const [allNames, setAllNames] = useState(false);
  const whatsapp = kind === "whatsapp";
  const { events: forEvents, dated } = SIGNUP_KIND[kind];
  // The date and note's words: a bulk upload's list, or paper forms.
  const about = kind === "bulk" ? copy.form.bulk : copy.form;

  async function choose(file: File) {
    setChosen(null);
    setColumn("");
    if (NOT_CSV.test(file.name)) return setFileError(copy.drop.notCsv(file.name));
    if (file.size > MAX_SIGNUP_FILE_BYTES) return setFileError(copy.drop.tooBig);
    const text = signupFileText(await file.arrayBuffer());
    setFileError(null);
    setChosen({ name: file.name, text });
  }

  // The file as the kind reads it.
  const fileRead = useMemo(
    () => chosen && readSignupFile(chosen.text, kind, organisation.country),
    [chosen, kind, organisation.country],
  );

  function startAgain() {
    setChosen(null);
    setColumn("");
    setFileError(null);
  }

  function dropped(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const [file] = event.dataTransfer.files;
    if (file) void choose(file);
  }

  const read = fileRead?.ok ? fileRead : null;
  // Only paper forms sign anyone up for an event, so only theirs have a column for one.
  const choices = read && forEvents ? signupEventColumns(read) : [];
  const chosenEvent = events.find((event) => event.id === eventId);
  // A column chosen, and then an event, are the upload's event sign-up; either alone is none.
  const eventColumn = column && eventId ? column : "";
  // What stops the import, though not the preview: each a line under the button.
  const blockers = [
    ...(read ? [] : [copy.preview.blockers.file]),
    ...(note.trim() ? [] : [NOTE_MISSING[kind]]),
    ...(column && !eventId ? [copy.preview.blockers.event] : []),
  ];
  // What the preview is sent, as text, so it's the same object, and the preview isn't worked out again, until something in it changes.
  const sent = !read
    ? null
    : JSON.stringify({
        kind,
        csv: chosen!.text,
        filename: chosen!.name,
        eventId: eventColumn ? eventId : null,
        eventColumn: eventColumn || null,
        // A kind whose people aren't dated by staff is dated today.
        signedOn: dated ? signedOn : today,
        note,
      } satisfies SignupUploadInput);
  const input = useMemo(() => (sent === null ? null : (JSON.parse(sent) as SignupUploadInput)), [sent]);

  return (
    <>
      {whatsapp ? (
        <Card span={6} title={<Numbered n={2}>{copy.form.groupTitle}</Numbered>} id="upload-forms">
          <div className={styles.fields}>
            <Field label={<Required>{copy.form.group}</Required>}>
              <TextInput
                value={note}
                required
                placeholder={copy.form.groupHint}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
          </div>
        </Card>
      ) : (
        <Card span={6} title={<Numbered n={2}>{about.formsTitle}</Numbered>} id="upload-forms">
          <div className={styles.fields}>
            {dated && (
              <Field label={<Required>{copy.form.signedOn}</Required>}>
                <DatePicker value={signedOn} onChange={setSignedOn} />
              </Field>
            )}
            <Field label={<Required>{about.note}</Required>}>
              <TextInput
                value={note}
                required
                placeholder={about.noteHint}
                onChange={(event) => setNote(event.target.value)}
              />
            </Field>
          </div>
        </Card>
      )}
      <Card
        span={3}
        title={<Numbered n={3}>{read ? chosen!.name : copy.steps.file}</Numbered>}
        id="upload-file"
        action={read && <LinkButton onClick={startAgain}>{copy.drop.another}</LinkButton>}
      >
        {read ? (
          <>
            <p>{copy.drop.read(read.rows.length, read.columns.length)}</p>
            <Table>
              <thead>
                <tr>
                  <th>{copy.columns.heading}</th>
                  <th>{copy.columns.goes}</th>
                  <th>{copy.columns.filled}</th>
                </tr>
              </thead>
              <tbody>
                {read.columns.map((c) => (
                  <tr key={c.index}>
                    <td>{c.heading}</td>
                    <td>
                      {c.heading === column ? (
                        <Tag tone="blue">{copy.columns.event}</Tag>
                      ) : c.field ? (
                        <Tag tone="green">{signupFieldLabel(c.field, organisation)}</Tag>
                      ) : (
                        <Tag tone="amber">{copy.columns.ignored}</Tag>
                      )}
                    </td>
                    <td>{c.filled}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </>
        ) : (
          <>
            <label
              className={dragging ? `${styles.drop} ${styles.dragging}` : styles.drop}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={dropped}
            >
              <strong>{copy.drop.title}</strong>
              <span>{copy.drop.or}</span>
              <FileInput
                aria-label={copy.drop.label}
                accept=".csv,.tsv,.txt,text/csv"
                onChange={(event) => {
                  const [file] = event.target.files!;
                  if (file) void choose(file);
                  event.target.value = "";
                }}
              />
            </label>
            {fileError && <Strip tone="red">{fileError}</Strip>}
            {fileRead && !fileRead.ok && <Strip tone="red">{refusedWords(fileRead, organisation)}</Strip>}
          </>
        )}
      </Card>
      <Card span={3} look="aside" title={copy.help.title} id="upload-help">
        <SignupUploadHelp
          kind={kind}
          organisation={organisation}
          open={allNames}
          onToggle={() => setAllNames(!allNames)}
        />
      </Card>
      {allNames && (
        <Card span={6} look="aside" title={copy.help.more} id="upload-names">
          <SignupColumnNames kind={kind} organisation={organisation} />
        </Card>
      )}

      {/* A paper upload's event, which its yes column signs people up for. */}
      {forEvents && (
        <Card span={6} title={<Numbered n={4}>{copy.form.eventTitle}</Numbered>} id="upload-event">
          <div className={styles.fields}>
            <Field label={copy.form.eventColumn}>
              <Select
                value={column}
                disabled={choices.length === 0}
                onChange={(event) => setColumn(event.target.value)}
              >
                <option value="">{copy.form.noColumn}</option>
                {choices.map((heading) => (
                  <option key={heading} value={heading}>
                    {heading}
                  </option>
                ))}
              </Select>
            </Field>
            {read && choices.length === 0 && <Strip tone="amber">{copy.form.noEventColumn}</Strip>}
            {/* The event, greyed out until there's a column saying who's going to it. */}
            <FieldSet label={copy.form.event} disabled={!column}>
              {chosenEvent ? (
                <p className={styles.chosen}>
                  <span>
                    <strong>
                      <ExternalLink href={chosenEvent.url}>{chosenEvent.name}</ExternalLink>
                    </strong>{" "}
                    <When at={chosenEvent.startAt} show="day" />
                  </span>
                  <LinkButton onClick={() => setEventId("")}>{copy.form.removeEvent}</LinkButton>
                </p>
              ) : (
                <div>
                  <Choices
                    search={copy.form.findEvent}
                    current={[]}
                    options={events.map((event) => ({
                      value: event.id,
                      label: event.name,
                      detail: staffDate(event.startAt, organisation),
                    }))}
                    row={(option) => (
                      <button type="button" className={styles.choice} onClick={() => setEventId(option.value)}>
                        {option.label} <span>{option.detail}</span>
                      </button>
                    )}
                  />
                </div>
              )}
            </FieldSet>
          </div>
        </Card>
      )}

      <SignupUploadPreview step={forEvents ? 5 : 4} input={input} blockers={blockers} {...actions} />
    </>
  );
}
