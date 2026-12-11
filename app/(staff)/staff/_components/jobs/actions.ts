"use server";

// The Server Actions of the scheduled jobs' pages: a job's button, and
// applying or discarding a held import; and Read again, on an email the
// read of Gmail didn't understand. Each is a public endpoint, so each
// calls requireStaff() before anything else (tests/checks/staff-auth.test.ts).
import { refreshStaff } from "../ui/refresh-staff";
import { refused, type FormResult } from "@/lib/form-result";
import { readAgain, type ReadAgain } from "@/lib/jobs/inbox-notifications.server";
import { importPath, isImportJob, jobsOf } from "@/lib/import-runs";
import { startJob } from "@/lib/jobs/start-job.server";
import { keepCaught } from "@/lib/oversight/errors-seen.server";
import { actionRequest } from "@/lib/site-url.server";
import { ownId, typedText } from "@/lib/staff-forms";
import { decideHeldImport, isPoliticianImport } from "@/lib/politicians/imports.server";
import { requireStaff } from "@/lib/accounts/auth.server";

/**
 * A job's button, bound to the job's name: starts a run of it by the staff
 * member, unless a run of it is going (lib/jobs/start-job.server.ts), and
 * answers at once, its pages refreshed to show it running. Any staff member
 * may run any job. The run's end is in the import log, shown on its page
 * like a scheduled one's. A run that won't start is kept as an error, as a
 * scheduled one's is when it's thrown, rather than crashing the page. The
 * name is the page's own, so thrown when it isn't a job's, or isn't one
 * that runs for the organisation.
 */
export async function runJobNow(job: string): Promise<FormResult<never>> {
  const { email, organisation } = await requireStaff("admin/scheduled-jobs");
  if (!isImportJob(job) || !jobsOf(organisation).includes(job))
    throw new Error("A job's button came with a name that isn't a job's here");
  try {
    await startJob(job, email, await actionRequest());
  } catch (error) {
    await keepCaught(error, importPath(job));
  }
  refreshStaff();
  return { ok: true };
}

/**
 * Applies or discards a held import of a body's members, from its job's
 * page. Which import, which job and which of the two are the form's own, so
 * thrown when they aren't those. Refused for an import no longer held, as
 * someone else decided it or a newer run replaced it since the page loaded.
 */
export async function decideImport(form: FormData): Promise<FormResult<"gone">> {
  const { email } = await requireStaff("admin/scheduled-jobs");
  const id = ownId(form);
  const decision = form.get("decision");
  const job = String(form.get("job") ?? "");
  if (decision !== "apply" && decision !== "discard") throw new Error("A held import's form came without its decision");
  if (!isPoliticianImport(job)) throw new Error("A held import's form came for a job that holds none");
  const decided = await decideHeldImport(id, decision, email);
  refreshStaff();
  return decided ? { ok: true } : refused("gone");
}

/**
 * Read again, on each email of the strip of mail the letters inbox didn't
 * understand: reads it again, as the job reads one that's just arrived,
 * for those who can open Correspondence, and shows the pages afresh.
 * Relayed, it's done, and its line goes; otherwise refused with what
 * reading made of it.
 */
export async function readAgainNow(form: FormData): Promise<FormResult<Exclude<ReadAgain, "relayed">>> {
  await requireStaff("politicians/correspondence");
  const outcome = await readAgain(typedText(form, "message"));
  refreshStaff();
  return outcome === "relayed" ? { ok: true } : refused(outcome);
}
