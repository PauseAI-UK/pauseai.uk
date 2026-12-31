"use client";

import { staffHref } from "@/lib/staff-links";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import Table from "@/components/ui/Table";
import Tag from "@/components/ui/Tag";
import { ErrorText, WarningText } from "@/components/ui/Text";
import { useReadAgain } from "@/components/ui/useReadAgain";
import { useSave } from "@/components/ui/useSave";
import { reportBrowserError, thrownByServer } from "@/lib/browser-errors";
import type { FormResult } from "@/lib/form-result";
import type { SignupUploadChanged } from "@/lib/supporters/signup-uploads.server";
import {
  SIGNUP_PILES,
  signupFields,
  signupPileCounts,
  signupWrongCells,
  type SignupField,
  type SignupPlan,
  type SignupPlanRow,
  type SignupKind,
  type SignupRowProblem,
  type SignupUploadInput,
} from "@/lib/supporters/signup-csv";
import { signupFieldLabel } from "./SignupUploadHelp";
import { Card } from "../ui/Grid";
import Numbered from "@/components/ui/Numbered";
import Strip from "../ui/Strip";
import styles from "./SignupUpload.module.css";
import { phoneWords } from "@/lib/phone";
import { useOrganisation } from "@/components/layout/Organisation";
import { postalCodeNameOf } from "@/lib/organisations";
import { emailSettingsCopy, settingsDate } from "@/lib/content/email-settings";
import { supportersCopy } from "./copy";

const copy = supportersCopy.signupUpload;
const words = copy.preview;
/** The columns' names, as what the file needs calls them. */
const fields = copy.help.fields;

/**
 * A cell of a field's column: as read, unless it's what's wrong with the row
 * (signupWrongCells()). Then it's as the file had it, in the danger colour if
 * it holds the row back, or the warning colour if it's left out of a row that
 * goes in.
 */
function Cell({ row, field, children }: { row: SignupPlanRow; field: SignupField; children: ReactNode }) {
  const wrong = signupWrongCells(row);
  if (wrong.error === field) return <ErrorText>{row.given[field] || children}</ErrorText>;
  if (wrong.warnings.includes(field)) return <WarningText>{row.given[field]}</WarningText>;
  return <>{children}</>;
}

/** Why a person is held back, in words. */
function whyHeld(problem: SignupRowProblem): string {
  return problem.kind === "unread-yes-no" ? words.unread(problem.value, problem.column) : words.problems[problem.kind];
}

/**
 * What will happen to one person, a lozenge each: held back and why, in the
 * danger colour; or what's left out of them, in the warning colour, then
 * whether they're already imported, the supporter they'll be, Luma, and how
 * they can be contacted: a WhatsApp member by newsletter texts alone, and
 * someone in a bulk upload by email alone.
 */
function Happens({ row, kind, postcodeName }: { row: SignupPlanRow; kind: SignupKind; postcodeName: string }) {
  const said = words.happens;
  if (row.pile === "held") {
    return (
      <span className={styles.lozenges}>
        <Tag tone="red">{said.notImported}</Tag>
        <Tag tone="red">{whyHeld(row.problem!)}</Tag>
      </span>
    );
  }
  return (
    <span className={styles.lozenges}>
      {row.warnings.map((warning) => (
        <Tag key={warning.kind} tone="amber">
          {words.warnings[warning.kind](postcodeName)}
        </Tag>
      ))}
      {!row.newEntry && <Tag>{said.alreadyImported}</Tag>}
      {row.newEntry && row.known && <Tag tone="blue">{said.known[row.known]}</Tag>}
      {row.pile === "register" && <Tag tone="green">{said.register}</Tag>}
      {row.pile === "going" && <Tag>{said.going}</Tag>}
      {row.newEntry && kind === "whatsapp" && <Tag tone="green">{said.texts}</Tag>}
      {row.newEntry && kind !== "whatsapp" && <Tag tone="green">{said.mailing}</Tag>}
      {row.newEntry && kind === "paper" && row.phone && <Tag tone="green">{said.phone}</Tag>}
      {row.notice === "bulk" && <Tag tone="amber">{said.notice}</Tag>}
      {row.notice === "no-email" && <Tag tone="red">{said.noEmail}</Tag>}
    </span>
  );
}

/** A copy function's words around where `fill` goes, split there: before it, and after. */
const around = (words: (fill: string) => string): [string, string] => {
  const [before, after] = words("\0").split("\0");
  return [before, after];
};

/**
 * Where and when the forms say they signed up, as the email to anyone with
 * "No bulk emails" says it, as typed: where in bold and quoted, as it's
 * what staff typed.
 */
function SignedWhere({ input }: { input: Pick<SignupUploadInput, "note" | "signedOn"> }) {
  const date = settingsDate(new Date(`${input.signedOn}T12:00:00Z`));
  const [before, after] = around((where) => emailSettingsCopy.bulkNotice.paper(where, date));
  return (
    <>
      {before}
      <strong>“{input.note.trim()}”</strong>
      {after}
    </>
  );
}

/** How many have "No bulk emails", so will be emailed, and where the email will say they signed. */
function NoticesLine({ n, input }: { n: number; input: Pick<SignupUploadInput, "note" | "signedOn"> }) {
  const [before, after] = around((where) => words.summary.notices(n, where));
  return (
    <li>
      {before}
      <SignedWhere input={input} />
      {after}
    </li>
  );
}

/**
 * Where a person comes in the table: those held back first, then those going
 * in with a value left out, as they're what needs doing, then the rest by
 * their pile.
 */
function shownOrder(row: SignupPlanRow): number {
  if (row.pile === "held") return 0;
  return row.warnings.length > 0 ? 1 : 1 + SIGNUP_PILES.indexOf(row.pile);
}

/** The people, each with what will happen to them, those that need doing first (shownOrder()). */
export function SignupPlanView({ plan }: { plan: SignupPlan }) {
  const organisation = useOrganisation();
  const { country } = organisation;
  const counts = signupPileCounts(plan);
  const fresh = plan.rows.filter((row) => row.newEntry);
  const shown = [...plan.rows].sort((a, b) => shownOrder(a) - shownOrder(b));
  const summary = words.summary;
  const known = fresh.filter((row) => row.known).length;
  const notices = plan.rows.filter((row) => row.notice === "bulk").length;
  const noEmail = plan.rows.filter((row) => row.notice === "no-email").length;
  // A WhatsApp group's file has only names and numbers.
  const whatsapp = plan.input.kind === "whatsapp";
  // A bulk upload takes no number.
  const phones = signupFields(plan.input.kind, country).includes("phone");
  // The town's column is there for a file that gives one.
  const towns = plan.rows.some((row) => row.city);

  return (
    <div className={styles.page}>
      <ul className={styles.summary}>
        <li>
          {summary.entries(fresh.length)} {summary.supporters(fresh.length - known, known)}
        </li>
        {counts.held > 0 && <li>{summary.held(counts.held)}</li>}
        {plan.eventName && <li>{summary.event(plan.eventName, counts.register)}</li>}
        {noEmail > 0 && <li>{summary.noEmail(noEmail)}</li>}
        {notices > 0 && <NoticesLine n={notices} input={plan.input} />}
      </ul>

      <Table>
        <thead>
          <tr>
            <th>{words.table.row}</th>
            <th>{fields.name.label}</th>
            {!whatsapp && <th>{fields.email.label}</th>}
            {phones && <th>{fields.phone.label}</th>}
            {!whatsapp && <th>{signupFieldLabel("postcode", organisation)}</th>}
            {towns && <th>{fields.town.label}</th>}
            <th className={styles.happens}>{words.table.happens}</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((row) => (
            <tr key={row.line}>
              <td>{row.line}</td>
              <td>{row.name}</td>
              {!whatsapp && (
                <td className={styles.email}>
                  <Cell row={row} field="email">
                    {row.email}
                  </Cell>
                </td>
              )}
              {phones && (
                <td className={styles.nowrap}>
                  <Cell row={row} field="phone">
                    {row.phone && phoneWords(row.phone, country)}
                  </Cell>
                </td>
              )}
              {!whatsapp && (
                <td className={styles.nowrap}>
                  <Cell row={row} field="postcode">
                    {row.postcode}
                  </Cell>
                </td>
              )}
              {towns && <td>{row.city}</td>}
              <td>
                <Happens row={row} kind={plan.input.kind} postcodeName={postalCodeNameOf(organisation).one} />
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </div>
  );
}

/** How long to wait after the last change, such as a key typed in the note, before working out the preview again. */
const PREVIEW_DELAY_MS = 400;

/**
 * The upload's Server Actions (app/(staff)/staff/_components/supporters/actions.ts), which the page hands in. Each
 * is refused when what the form chose doesn't fit the file, or can't be used any more.
 */
export type SignupUploadActions = {
  preview: (input: SignupUploadInput) => Promise<FormResult<"bad-choice", { plan: SignupPlan }>>;
  finish: (
    input: SignupUploadInput,
    signature: string,
  ) => Promise<FormResult<"bad-choice" | "changed", { uploadId: number }, SignupUploadChanged>>;
};

/** What the last step has to show of an input: what it would do, or that it was refused, or that asking failed. */
type Outcome = SignupPlan | "bad-choice" | "failed";

/** That the preview is being worked out: a spinner, and the words in italics. */
function Working({ children }: { children: React.ReactNode }) {
  return (
    <p className={styles.working} role="status">
      <span className={styles.spinner} aria-hidden="true" />
      {children}
    </p>
  );
}

/** How often an import's page asks again whether Luma's been read. */
const READ_AGAIN_MS = 5000;

/**
 * On an import's page, while the Luma import it started is still to read its
 * event's guests: a spinner, and the page asked for again every few seconds,
 * which leaves this out once they're read.
 */
export function LumaReading() {
  useReadAgain(READ_AGAIN_MS);
  return <Working>{copy.result.lumaReading}</Working>;
}

/**
 * The last step of an upload: what importing `input` will do, as the server
 * works it out a moment after it last changed, and the button to import it,
 * greyed with what stops it listed under it. Until a
 * change is worked out, the last preview stays, and can't be imported. If what's
 * held has moved on by the time it's imported, it shows what would happen now
 * instead, for another look. An import that fails says so over the preview,
 * which stays, to try again.
 */
export default function SignupUploadPreview({
  step,
  input,
  blockers,
  preview,
  finish,
}: SignupUploadActions & {
  /** Its number among the form's steps. */
  step: number;
  input: SignupUploadInput | null;
  blockers: string[];
}) {
  const router = useRouter();
  const [outcome, setOutcome] = useState<{ of: SignupUploadInput; is: Outcome } | null>(null);
  // The input that changed on the server before it went in: the notice stays
  // until something else is chosen, however often the preview runs again
  // (as it does when the page is refreshed after the import).
  const [changedFor, setChangedFor] = useState<SignupUploadInput | null>(null);
  const changed = changedFor !== null && changedFor === input;
  // The input last sent to be imported: an import that failed is said until something else is chosen.
  const [triedFor, setTriedFor] = useState<SignupUploadInput | null>(null);
  const [importIt, pending, failed] = useSave(finish, {
    done: (finished) => {
      if (finished.ok) router.push(staffHref.signupUpload(finished.uploadId));
      else if (finished.reason === "bad-choice") setOutcome({ of: input!, is: finished.reason });
      else {
        setChangedFor(input);
        setOutcome({ of: input!, is: finished.plan });
      }
    },
  });

  useEffect(() => {
    if (!input) return;
    let gone = false;
    const timer = setTimeout(() => {
      preview(input).then(
        (result) => {
          if (gone) return;
          setOutcome({ of: input, is: result.ok ? result.plan : result.reason });
        },
        (error: unknown) => {
          // As useSave does: the server has kept its own, and the site is told of one the browser threw.
          if (!thrownByServer(error)) reportBrowserError("browser-other", error);
          if (!gone) setOutcome({ of: input, is: "failed" });
        },
      );
    }, PREVIEW_DELAY_MS);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [input, preview]);

  const stale = outcome?.of !== input;
  const plan = input && outcome && typeof outcome.is === "object" ? outcome.is : null;
  const fresh = plan ? plan.rows.filter((row) => row.newEntry).length : 0;
  const registering = plan ? signupPileCounts(plan).register : 0;

  function importNow() {
    setTriedFor(input);
    importIt(plan!.input, plan!.signature);
  }

  // What's in the last step: why there's nothing yet, what went wrong, or the plan, the last one while a change is worked out.
  const shown = !input ? (
    <p>{words.needsFile}</p>
  ) : !outcome ? (
    <Working>{words.loading}</Working>
  ) : outcome.is === "failed" ? (
    <Strip tone="red">{words.failed}</Strip>
  ) : outcome.is === "bad-choice" ? (
    <Strip tone="red">{copy.refused.badChoice}</Strip>
  ) : (
    <div className={styles.page}>
      {changed && <Strip tone="amber">{words.changed}</Strip>}
      {failed && triedFor === input && <Strip tone="red">{words.failed}</Strip>}
      {stale && <Working>{words.loading}</Working>}
      <SignupPlanView plan={outcome.is} />
    </div>
  );

  return (
    <Card span={6} title={<Numbered n={step}>{copy.steps.check}</Numbered>} id="upload-check">
      {shown}
      <div className={styles.actions}>
        {plan && fresh + registering === 0 ? (
          <p>{words.nothing}</p>
        ) : (
          <Button
            variant="primary"
            fit
            pending={pending}
            disabled={!plan || stale || blockers.length > 0}
            onClick={importNow}
          >
            {plan?.eventName ? words.importNow(fresh, registering) : words.importOnly(fresh)}
          </Button>
        )}
      </div>
      {blockers.length > 0 && (
        <ul className={styles.blockers}>
          {blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      )}
    </Card>
  );
}
