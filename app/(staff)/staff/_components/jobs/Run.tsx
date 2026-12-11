import { STAFF_WORDS_LOCALE } from "@/lib/staff-vocabulary";
import { postalCodeNameOf, type Organisation } from "@/lib/organisations";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { gmailMessageLink } from "@/lib/email/gmail-links";
import type { FormResult } from "@/lib/form-result";
import type {
  AnyImportRun,
  ControlAiImport,
  ControlAiStatementImport,
  EdmImport,
  LumaImport,
  CivicrmImport,
  GmailReading,
  PoliticianImport,
  Sending,
  Tidying,
  PostalCodesImport,
  PressSurvey,
} from "@/lib/import-run-types";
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

/** A run as a row of its job's page, or on one line, as its card has it (RunBox). */
type Variant = "row" | "line";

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
function Decision({ run, decision, decide }: { run: PoliticianImport; decision: "apply" | "discard"; decide: Decide }) {
  return (
    <ResultForm action={decide} says={jobsCopy.runs.refused} atTop={["gone"]}>
      <input type="hidden" name="id" value={run.id} />
      <input type="hidden" name="job" value={run.job} />
      <input type="hidden" name="decision" value={decision} />
      <SubmitButton variant={decision === "apply" ? "primary" : "ghost"} size="small">
        {politiciansCopy.politicianImports[decision]}
      </SubmitButton>
      <Refusal />
    </ResultForm>
  );
}

/**
 * An import of a body's members: who it added, changed and found had left,
 * then what a person should look at first, the names changed and the seats no
 * postcode would find, and the salutations unlike the rule's; for
 * Parliament's, the constituencies with no MP; and what relinking did. A held
 * one can be applied or discarded, given `decide`.
 */
function PoliticianImportRun({
  run,
  decide,
  open,
  variant,
  organisation,
}: {
  run: PoliticianImport;
  decide?: Decide;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  if (run.status === "failed")
    return <RunBox organisation={organisation} run={run} summary={null} open={open} variant={variant} />;
  const words = politiciansCopy.politicianImports;
  const { changes, vacant, relinked } = run.result;
  const { added, changed, left, renamed, unofficial, salutations } = changes;
  const count = importChangeCount(changes) + renamed.length + unofficial.length + salutations.length;
  const summary = [words.result({ added: added.length, changed: changed.length, left: left.length })];
  if (vacant?.length) summary.push(words.vacant(vacant.length));
  if (relinked) summary.push(words.relinked(relinked));
  return (
    <RunBox
      organisation={organisation}
      run={run}
      open={open}
      variant={variant}
      summary={summary.join(" ")}
      actions={
        run.status === "held" &&
        decide && (
          <>
            <Decision run={run} decision="apply" decide={decide} />
            <Decision run={run} decision="discard" decide={decide} />
          </>
        )
      }
    >
      {count + (vacant?.length ?? 0) > 0 && (
        <>
          <Lines heading={words.renamed} lines={renamed.map((r) => `${r.from} → ${r.to}`)} />
          <Lines heading={words.unofficial} lines={unofficial.map((u) => `${u.constituency}: ${u.name}`)} />
          <Politicians heading={words.added} politicians={added.map((m) => ({ ...m, email: m.emails[0] ?? null }))} />
          <Politicians heading={words.left} politicians={left} />
          <Lines
            heading={words.changed}
            lines={changed.map((c) => `${c.name}: ${Object.keys(c.changed).join(", ")}`)}
          />
          <Lines heading={words.salutations} lines={salutations.map((s) => `${s.name}: ${s.ours} → ${s.rule}`)} />
          <Lines heading={words.noMp} lines={vacant ?? []} />
        </>
      )}
    </RunBox>
  );
}

/** A copy of ControlAI's statement's supporters: what it did. Links it couldn't match are a problem of the run. */
function ControlAiStatementRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: ControlAiStatementImport;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={run.status === "failed" ? null : jobsCopy.controlAiStatement.result(run.result)}
      open={open}
      variant={variant}
    />
  );
}

/** A copy of the EDM's signers: what it did. Signers it couldn't match are a problem of the run. */
function EdmRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: EdmImport;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={run.status === "failed" ? null : jobsCopy.edm.result(run.result)}
      open={open}
      variant={variant}
    />
  );
}

/** A call of the press survey: what it searched, found and read, and what's left to read. */
function PressRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: PressSurvey;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={run.status === "failed" ? null : pressCopy.job.result(run.result)}
      open={open}
      variant={variant}
    />
  );
}

/** A copy of ControlAI's letter's signatories: what it did, and the names it couldn't place. */
function ControlAiRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: ControlAiImport;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  if (run.status === "failed")
    return <RunBox organisation={organisation} run={run} summary={null} open={open} variant={variant} />;
  const { result } = run;
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={jobsCopy.controlAi.result(result)}
      open={open}
      variant={variant}
    >
      {result.problems.length > 0 && (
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
      )}
    </RunBox>
  );
}

/** A copy of the Luma calendar: the counts, the hosts changed, the sign-ups registered again, the places looked up, and why it stopped early if it did. */
function LumaRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: LumaImport;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  if (run.status === "failed")
    return <RunBox organisation={organisation} run={run} summary={null} open={open} variant={variant} />;
  const { stoppedBy, hostsChanged, contactPages, registered, eventsTagged, places } = run.result;
  return (
    <RunBox
      organisation={organisation}
      run={run}
      open={open}
      variant={variant}
      summary={
        <>
          {jobsCopy.luma.result(run.result)}
          {hostsChanged !== undefined && <> {jobsCopy.luma.hostsChanged(hostsChanged)}</>}
          {contactPages !== undefined && <> {jobsCopy.luma.contactPages(contactPages)}</>}
          {Boolean(registered) && <> {jobsCopy.luma.registered(registered!)}</>}
          {Boolean(eventsTagged) && <> {jobsCopy.luma.eventsTagged(eventsTagged!)}</>}
          {places && <> {jobsCopy.luma.places(places)}</>}
          {stoppedBy && <> {jobsCopy.luma.stoppedBy[stoppedBy]}</>}
        </>
      }
    />
  );
}

/** A pull from CiviCRM: the counts, and why nobody was marked gone, if no one was. */
function CivicrmRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: CivicrmImport;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={run.status === "failed" ? null : jobsCopy.civicrm.result(run.result)}
      open={open}
      variant={variant}
    />
  );
}

/**
 * A read of Gmail: the totals, then each account's, with whether it
 * couldn't be read, or was disconnected; for the letters inbox, what it
 * relayed, and each message it couldn't account for, with a link to it in
 * Gmail; and in its summary, what its search for addresses staff added
 * found. One that stopped as another was reading says so, as the Luma
 * import's does.
 */
function GmailRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: GmailReading;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  if (run.status === "failed")
    return <RunBox organisation={organisation} run={run} summary={null} open={open} variant={variant} />;
  if (run.result.stoppedBy) {
    return (
      <RunBox
        organisation={organisation}
        run={run}
        summary={jobsCopy.luma.stoppedBy[run.result.stoppedBy]}
        open={open}
        variant={variant}
      />
    );
  }
  const words = jobsCopy.gmailReading;
  const inbox = lettersCopy.lettersInbox;
  const { accounts, searched } = run.result;
  const summary = words.result(accounts);
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={searched ? `${summary.replace(/\.?$/, ".")} ${words.searched(searched)}` : summary}
      open={open}
      variant={variant}
    >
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
    </RunBox>
  );
}

/** An hour's sending: the counts. */
function SendingRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: Sending;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={run.status === "failed" ? null : jobsCopy.sending.result(run.result)}
      open={open}
      variant={variant}
    />
  );
}

/** A night's tidying: the counts. */
function TidyingRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: Tidying;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={run.status === "failed" ? null : jobsCopy.tidying.result(run.result)}
      open={open}
      variant={variant}
    />
  );
}

/** An import of a country's postal codes: the counts. */
function PostalCodesRun({
  run,
  open,
  variant,
  organisation,
}: {
  run: PostalCodesImport;
  open?: boolean;
  variant?: Variant;
  organisation: Organisation;
}) {
  return (
    <RunBox
      organisation={organisation}
      run={run}
      summary={run.status === "failed" ? null : jobsCopy.postalCodes(postalCodeNameOf(organisation)).result(run.result)}
      open={open}
      variant={variant}
    />
  );
}

/**
 * One run from the import log, as a row of its job's page, `open` saying
 * whether its detail starts unfolded; or as `variant` "line", on one line,
 * as its job's card has it (RunBox).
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
  variant?: Variant;
  organisation: Organisation;
}) {
  switch (run.job) {
    case "import-parliament":
    case "import-scottish-parliament":
    case "import-senedd":
    case "import-ni-assembly":
      return (
        <PoliticianImportRun organisation={organisation} run={run} decide={decide} open={open} variant={variant} />
      );
    case "import-controlai":
      return <ControlAiRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "import-controlai-statement":
      return <ControlAiStatementRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "import-edm":
      return <EdmRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "import-press":
      return <PressRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "import-luma":
      return <LumaRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "import-civicrm":
      return <CivicrmRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "read-gmail":
      return <GmailRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "send-mailings":
      return <SendingRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "tidy-logs":
      return <TidyingRun organisation={organisation} run={run} open={open} variant={variant} />;
    case "import-postal-codes":
      return <PostalCodesRun organisation={organisation} run={run} open={open} variant={variant} />;
  }
}
