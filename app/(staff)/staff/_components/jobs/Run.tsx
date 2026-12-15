import type { ReactNode } from "react";
import { STAFF_WORDS_LOCALE } from "@/lib/staff-vocabulary";
import { postalCodeNameOf, type Organisation } from "@/lib/organisations";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { gmailMessageLink } from "@/lib/email/gmail-links";
import type { FormResult } from "@/lib/form-result";
import type { ImportJob, PoliticianImportJob } from "@/lib/import-runs";
import type { AnyImportRun, ImportRunStatus, JobResults, PoliticianImportResult } from "@/lib/import-run-types";
import type { House } from "@/lib/politicians/filters";
import { importChangeCount } from "@/lib/politicians/import-changes";
import { pressCopy } from "@/lib/press/copy";
import RunBox from "./RunBox";
import { Muted } from "@/components/ui/Text";
import Table from "@/components/ui/Table";
import OpenInGmail from "../ui/OpenInGmail";
import { Refusal, ResultForm } from "../ui/ResultForm";
import { politiciansCopy } from "../politicians/copy";
import { lettersCopy } from "../letters/copy";
import { jobsCopy } from "./copy";

/** The Server Action that applies or discards a held import: refused for one that's held no longer. */
export type Decide = (form: FormData) => Promise<FormResult<"gone">>;

/** Who a politician is, as a run lists them: where they sit and their name. */
type Listed = { name?: string; house?: House; constituency?: string | null; email?: string | null };

/**
 * Politicians a run added, lost or changed, each by where they sit and
 * their name, in the order a person reads them. Runs from before every body was read have only MPs, without
 * a house.
 */
function Politicians({ heading, politicians }: { heading: string; politicians: Listed[] }) {
  if (politicians.length === 0) return null;
  const where = (p: Listed) => `${p.constituency ?? politiciansCopy.houses[p.house!]}: ${p.name}`;
  // In the order a person reads them, a number in a name as a number: Gone 2 before Gone 10.
  const sorted = [...politicians].sort((a, b) =>
    where(a).localeCompare(where(b), STAFF_WORDS_LOCALE, { numeric: true }),
  );
  return (
    <>
      <h4>
        {heading} ({politicians.length})
      </h4>
      <ul>
        {sorted.map((p) => (
          <li key={where(p)}>
            {where(p)}
            {p.email === null ? ` (${politiciansCopy.politicians.noEmail})` : ""}
          </li>
        ))}
      </ul>
    </>
  );
}

/** A list of lines under a heading with how many, or nothing if there are none. */
function Lines({ heading, lines }: { heading: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <>
      <h4>
        {heading} ({lines.length})
      </h4>
      <ul>
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </>
  );
}

/**
 * One button, in a form of its own, so the decision travels as a field. An
 * import that's held no longer is said at the page's top, as the page then
 * shows it without its buttons.
 */
function Decision({
  id,
  job,
  decision,
  decide,
}: {
  id: number;
  job: PoliticianImportJob;
  decision: "apply" | "discard";
  decide: Decide;
}) {
  return (
    <ResultForm action={decide} says={jobsCopy.runs.refused} atTop={["gone"]}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="job" value={job} />
      <input type="hidden" name="decision" value={decision} />
      <SubmitButton variant={decision === "apply" ? "primary" : "ghost"} size="small">
        {politiciansCopy.politicianImports[decision]}
      </SubmitButton>
      <Refusal />
    </ResultForm>
  );
}

/**
 * What a run that ended shows: its job's summary of what it found, on its
 * line; the detail folded under it, if it has any; and buttons that stay
 * outside the fold.
 */
type Shown = { summary: ReactNode; detail?: ReactNode; actions?: ReactNode };

/** The run a view is of, besides its job and result: which it is, how it ended, the action that decides a held one, and whose pages it's on. */
type Ended = {
  id: number;
  status: Exclude<ImportRunStatus, "failed">;
  decide?: Decide;
  organisation: Organisation;
};

/** How a job's run that ended shows, from its result. */
type View<Job extends ImportJob> = (result: JobResults[Job], of: Ended & { job: Job }) => Shown;

/**
 * An import of a body's members: who it added, changed and found had left,
 * then what a person should look at first, the names changed and the seats no
 * postcode would find, and the salutations unlike the rule's; for
 * Parliament's, the constituencies with no MP; and what relinking did. A held
 * one can be applied or discarded, given `decide`.
 */
function politicianImport(
  { changes, vacant, relinked }: PoliticianImportResult,
  { id, job, status, decide }: Ended & { job: PoliticianImportJob },
): Shown {
  const words = politiciansCopy.politicianImports;
  const { added, changed, left, renamed, unofficial, salutations } = changes;
  const count = importChangeCount(changes) + renamed.length + unofficial.length + salutations.length;
  const summary = [words.result({ added: added.length, changed: changed.length, left: left.length })];
  if (vacant?.length) summary.push(words.vacant(vacant.length));
  if (relinked) summary.push(words.relinked(relinked));
  return {
    summary: summary.join(" "),
    actions: status === "held" && decide && (
      <>
        <Decision id={id} job={job} decision="apply" decide={decide} />
        <Decision id={id} job={job} decision="discard" decide={decide} />
      </>
    ),
    detail: count + (vacant?.length ?? 0) > 0 && (
      <>
        <Lines heading={words.renamed} lines={renamed.map((r) => `${r.from} → ${r.to}`)} />
        <Lines heading={words.unofficial} lines={unofficial.map((u) => `${u.constituency}: ${u.name}`)} />
        <Politicians heading={words.added} politicians={added.map((m) => ({ ...m, email: m.emails[0] ?? null }))} />
        <Politicians heading={words.left} politicians={left} />
        <Lines heading={words.changed} lines={changed.map((c) => `${c.name}: ${Object.keys(c.changed).join(", ")}`)} />
        <Lines heading={words.salutations} lines={salutations.map((s) => `${s.name}: ${s.ours} → ${s.rule}`)} />
        <Lines heading={words.noMp} lines={vacant ?? []} />
      </>
    ),
  };
}

/** A copy of ControlAI's letter's signatories: what it did, and the names it couldn't place. */
const controlAiLetter: View<"import-controlai"> = (result) => ({
  summary: jobsCopy.controlAi.result(result),
  detail: result.problems.length > 0 && (
    <Table>
      <thead>
        <tr>
          <th>{jobsCopy.controlAi.columns.name}</th>
          <th>{jobsCopy.controlAi.columns.problem}</th>
        </tr>
      </thead>
      <tbody>
        {result.problems.map((problem) => (
          <tr key={problem.name}>
            <td>{problem.name}</td>
            <td>
              {jobsCopy.controlAi.kinds[problem.kind]}
              {problem.candidates.length > 0 && <Muted> {problem.candidates.join(", ")}</Muted>}
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  ),
});

/** A copy of the Luma calendar: the counts, the hosts changed, the sign-ups registered again, the places looked up, and why it stopped early if it did. */
const luma: View<"import-luma"> = (result) => {
  const { stoppedBy, hostsChanged, contactPages, registered, eventsTagged, places } = result;
  return {
    summary: (
      <>
        {jobsCopy.luma.result(result)}
        {hostsChanged !== undefined && <> {jobsCopy.luma.hostsChanged(hostsChanged)}</>}
        {contactPages !== undefined && <> {jobsCopy.luma.contactPages(contactPages)}</>}
        {Boolean(registered) && <> {jobsCopy.luma.registered(registered!)}</>}
        {Boolean(eventsTagged) && <> {jobsCopy.luma.eventsTagged(eventsTagged!)}</>}
        {places && <> {jobsCopy.luma.places(places)}</>}
        {stoppedBy && <> {jobsCopy.luma.stoppedBy[stoppedBy]}</>}
      </>
    ),
  };
};

/**
 * A read of Gmail: the totals, then each account's, with whether it
 * couldn't be read, or was disconnected; for the letters inbox, what it
 * relayed, and each message it couldn't account for, with a link to it in
 * Gmail; and in its summary, what its search for addresses staff added
 * found. One that stopped as another was reading says so, as the Luma
 * import's does.
 */
const gmail: View<"read-gmail"> = ({ accounts, searched, stoppedBy }) => {
  if (stoppedBy) return { summary: jobsCopy.luma.stoppedBy[stoppedBy] };
  const words = jobsCopy.gmailReading;
  const inbox = lettersCopy.lettersInbox;
  const summary = words.result(accounts);
  return {
    summary: searched ? `${summary.replace(/\.?$/, ".")} ${words.searched(searched)}` : summary,
    detail: (
      <ul>
        {accounts.map((a) => (
          <li key={a.account}>
            {words.account(a)}
            {a.relayed !== undefined &&
              ` ${inbox.result({ relayed: a.relayed, spam: a.spam!, uncertain: a.uncertain! })}`}
            {!!a.oneOffs && ` ${words.oneOffs(a.oneOffs)}`}
            {!!a.answers && ` ${words.answers(a.answers)}`}
            {a.caughtUp && ` ${words.caughtUp}`}
            {a.restarted && ` ${words.restarted}`}
            {a.error && <Muted> {a.disconnected ? words.disconnected : words.failed(a.error)}</Muted>}
            {!!a.notUnderstood?.length && (
              <>
                {" "}
                {inbox.notUnderstood}
                <ul>
                  {a.notUnderstood.map((m) => (
                    <li key={m.gmailMessageId}>
                      {m.from}, &ldquo;{m.subject}&rdquo;: {inbox.reasons[m.reason]}.{" "}
                      <OpenInGmail href={gmailMessageLink(a.account, m.gmailMessageId)} account={a.account} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </li>
        ))}
      </ul>
    ),
  };
};

/**
 * How each job's run shows once it has ended: a view for every job, so a
 * job without one doesn't compile. Most are the job's summary of its
 * counts alone; what a run couldn't match or read is a problem of the run,
 * which every run's line lists (RunBox).
 */
const VIEWS: { [Job in ImportJob]: View<Job> } = {
  "import-luma": luma,
  "import-civicrm": (result) => ({ summary: jobsCopy.civicrm.result(result) }),
  "read-gmail": gmail,
  "send-mailings": (result) => ({ summary: jobsCopy.sending.result(result) }),
  "import-parliament": politicianImport,
  "import-scottish-parliament": politicianImport,
  "import-senedd": politicianImport,
  "import-ni-assembly": politicianImport,
  "import-controlai": controlAiLetter,
  "import-controlai-statement": (result) => ({ summary: jobsCopy.controlAiStatement.result(result) }),
  "import-edm": (result) => ({ summary: jobsCopy.edm.result(result) }),
  "import-press": (result) => ({ summary: pressCopy.job.result(result) }),
  "tidy-logs": (result) => ({ summary: jobsCopy.tidying.result(result) }),
  "import-postal-codes": (result, { organisation }) => ({
    summary: jobsCopy.postalCodes(postalCodeNameOf(organisation)).result(result),
  }),
};

/** What a run of `job` that ended with `result` shows, by its job's view. */
function shown<Job extends ImportJob>(job: Job, result: JobResults[Job], of: Ended): Shown {
  const views: { [One in ImportJob]: View<One> } = VIEWS;
  return views[job](result, { ...of, job });
}

/**
 * One run from the import log, as a row of its job's page, `open` saying
 * whether its detail starts unfolded; or as `variant` "line", on one line,
 * as its job's card has it (RunBox). One that failed has its error in
 * place of what its job's view shows.
 */
export default function Run({
  run,
  decide,
  open,
  variant,
  organisation,
}: {
  run: AnyImportRun;
  decide?: Decide;
  open?: boolean;
  variant?: "row" | "line";
  organisation: Organisation;
}) {
  const { summary, detail, actions }: Shown =
    run.status === "failed"
      ? { summary: null }
      : shown(run.job, run.result, { id: run.id, status: run.status, decide, organisation });
  return (
    <RunBox organisation={organisation} run={run} summary={summary} open={open} variant={variant} actions={actions}>
      {detail}
    </RunBox>
  );
}
