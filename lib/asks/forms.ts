// Reads the forms about asks (lib/staff-forms.ts has the readers every form
// uses): an ask's own form and its page's URL, and an answer set on a
// politician's page.
import { staffHref } from "@/lib/staff-links";
import { refused, type FormResult } from "@/lib/form-result";
import { firstOf, type ParamValue } from "@/lib/list-params";
import { staffBack } from "@/lib/staff-back";
import { ownId, ownText, typedText } from "@/lib/staff-forms";
import { answeredByHand, ASK_STATUSES, INVITED, type AskKind, type RecordedStatus } from "./asks";

/** How the last save of an ask went, as the asks page says it: an ask added, saved or deleted. */
export const ASK_NOTICES = ["added", "saved", "deleted"] as const;
export type AskNotice = (typeof ASK_NOTICES)[number];

/**
 * An ask's form, from its URL: the page to go back to after saving (the
 * asks page unless it's another staff page), and how the last save went,
 * or null for none, or a notice that isn't one of these.
 */
export function askFormSearch(params: Record<string, ParamValue>): { back: string; notice: AskNotice | null } {
  const notice = ASK_NOTICES.find((one) => one === firstOf(params.notice)) ?? null;
  return { back: staffBack(firstOf(params.back), staffHref.asks), notice };
}

export type AskForm = {
  title: string;
  kind: AskKind;
  date: string;
  url: string | null;
};

/**
 * An ask's form: a title, a kind and a date (yyyy-mm-dd), and maybe a link
 * (one of ours, from /, or another site's, https://).
 * All of it is the form's own doing, so anything else is thrown: the kind
 * and the date come from its buttons and its date picker, and its Save is
 * off until there's a title and a date, and any link is a whole one.
 */
export function askFrom(form: FormData): AskForm {
  const title = typedText(form, "title");
  const kind = typedText(form, "kind");
  const date = typedText(form, "date");
  const url = typedText(form, "url");
  if (!Object.hasOwn(ASK_STATUSES, kind)) throw new Error("An ask's form came without its kind");
  if (!(/^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date))))
    throw new Error("An ask's form came without a date, or with one that isn't one");
  if (!title) throw new Error("An ask's form came without its title");
  if (url && !url.startsWith("https://")) throw new Error("An ask's form came with a link that isn't a whole one");
  return { title, kind: kind as AskKind, date, url: url || null };
}

export type StatusForm = { politicianId: number; ask: string; status: RecordedStatus | null; note: string };

/**
 * Setting an answer to an ask on a politician's page: only an ask staff
 * record by hand (answeredByHand), and a status some kind of ask allows,
 * INVITED among them, or blank to clear it, with a note of how they know.
 * Whether the ask's kind allows it is the database's to say. Whom, which
 * ask and the status are the form's own, so thrown when they aren't those;
 * the note is typed, and refused when it's blank.
 */
export function statusFrom(form: FormData): FormResult<"blank", StatusForm> {
  const politicianId = ownId(form, "politicianId");
  const ask = ownText(form, "ask");
  const status = typedText(form, "status");
  const statuses: readonly string[] = [...Object.values(ASK_STATUSES).flat(), INVITED];
  if (!answeredByHand(ask)) throw new Error("An answer's form came for an ask an import fills");
  if (status && !statuses.includes(status)) throw new Error("An answer's form came with a status no ask allows");
  const note = typedText(form, "note");
  if (!note) return refused("blank");
  return { ok: true, politicianId, ask, status: (status as RecordedStatus) || null, note };
}
