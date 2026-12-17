// What the audit log holds: each action, and the details logged with it.
// logChange (lib/oversight/audit-log.server.ts) writes only what AuditDetails says; the
// log's pages read StoredAuditDetails, which adds what rows logged earlier
// may still hold, as the log keeps a politician's history while they're here
// and everything else for a month (lib/jobs/log-retention.server.ts).
import type { RecordedStatus } from "@/lib/asks/asks";
import type { BroadcastTerms } from "@/lib/broadcasts/broadcasts";
import type { FieldChange } from "./field-changes";
import type { PoliticianImportJob } from "./import-runs";
import type { ImportedFields } from "@/lib/politicians/import-changes";
import type { SavedList } from "./saved-filters";
import type { DownloadFormat } from "./staff-list";
import type { Permission } from "@/lib/accounts/permissions";
import type { Ask } from "@/lib/asks/records.server";
import type { DeliveryProblem } from "@/lib/email/email.server";
import type { ErasureResult } from "@/lib/erasure/erase.server";
import type { MailingState } from "@/lib/mailings/drafts.server";
import type { NoteTarget } from "@/lib/notes/records.server";
import type { House } from "@/lib/politicians/records.server";

/** How many a sync added, removed or changed. */
type SyncCounts = { added: number; removed: number; changed: number };

/** Which body's import, and how many politicians it added, found had left, or changed. */
type ImportCounts = { job: PoliticianImportJob; added: number; left: number; changed: number };

/** A download of a list: its filters in words, its format, how many rows, and a vCard file's code. */
type DownloadDetails = { filters: string[]; format: DownloadFormat; rows: number; code?: string };

/** A politician added by hand or by a signatory import, with their ID. */
type HandAddedPolitician = {
  id: number;
  house: House;
  name: string;
  salutation: string;
  constituency: string | null;
  party: string;
  email: string | null;
};

/** A politician as the sync copied them from Airtable, by their record. */
type SyncedPolitician = {
  airtableId: string;
  name: string;
  salutation: string;
  email: string | null;
  status: "in_office" | "died" | "retired" | "left_office";
  house: "commons" | "lords" | "scottish-parliament" | "senedd" | "ni-assembly" | "other";
  constituency: string | null;
  party: string;
  country: "england" | "scotland" | "wales" | "northern-ireland" | null;
  notes: string;
  importantTarget: boolean;
  personalConnection: boolean;
};

/** An MP as the MP sync copied them, with their ID. */
type SyncedMp = {
  id: number;
  airtableId: string;
  house: "commons";
  name: string;
  salutation: string;
  constituency: string;
  party: string;
  email: string | null;
};

/** What an edit changed, each field before and after, with whom it's about. */
type PoliticianEdit = { id: number; name: string; changed: Record<string, FieldChange> };

/** What a list's download is logged as (staffDownload). */
export type DownloadAction =
  "download supporters" | "download blocked emails" | "download letters" | "download conference sign-ups";

/** Each action logChange logs, and its details. */
export type AuditDetails = { [A in DownloadAction]: DownloadDetails } & {
  "set status": { politicianId: number; ask: string; status: RecordedStatus | null; date: string | null; note: string };
  /** By an import, from their body's list. */
  "add politician": { id: number } & ImportedFields;
  /** An import's or a staff member's edit; an import's change of status, with when it happened and why. */
  "edit politician": PoliticianEdit & { date?: string | null; note?: string };
  // With staff's note of why, but for one added before notes.
  "add politician address": { politicianId: number; address: string; note?: string };
  "remove politician address": { politicianId: number; address: string };
  "apply politician import": ImportCounts;
  "hold politician import": ImportCounts;
  "apply held politician import": { id: number; job: PoliticianImportJob };
  "discard held politician import": { id: number; job: PoliticianImportJob };
  "import ControlAI letter": { added: number; removed: number; problems: number };
  "import sign-ups": { uploadId: number; imported: number; heldBack: number };
  "add ask": Ask;
  "edit ask": Ask;
  "delete ask": Ask;
  /** A campaign staff made on the staff site: its slug, title and the ask it puts. */
  "add campaign": { slug: string; title: string; ask: string | null };
  "edit campaign": { slug: string; title: string; ask: string | null };
  /** A campaign's second send: when, as an ISO time, and its opening line; both null for none. */
  "set second send": { slug: string; at: string | null; opening: string | null };
  "delete campaign": { slug: string; title: string; ask: string | null };
  /** A conference: its slug, name, the nights it offers beds for and its events, by Luma's IDs. */
  "add conference": { slug: string; name: string; nights: string[]; events: string[] };
  "edit conference": { slug: string; name: string; nights: string[]; events: string[] };
  /** Staff approving or declining someone's place at a conference's event: the guest and event, by Luma's IDs. */
  "decide conference place": { slug: string; guest: string; event: string; decision: "approved" | "declined" };
  /** Staff approving or declining someone's bed at a conference: their sign-up, by its ID. */
  "decide conference bed": { slug: string; signup: number; decision: "approved" | "declined" };
  "add note": { noteId: number } & NoteTarget;
  "edit note": { noteId: number } & NoteTarget;
  "delete note": { noteId: number } & NoteTarget;
  "save filter": { id: number; list: SavedList };
  "update filter": { id: number; list: SavedList };
  "rename filter": { id: number; list: SavedList };
  "delete filter": { id: number; list: SavedList };
  "erase supporter": { id: number; reference: string } & Omit<ErasureResult, "notCleared">;
  "add staff account": { email: string; to: Permission[] };
  "set staff permissions": { email: string; from: Permission[]; to: Permission[] };
  "remove staff account": { email: string; permissions: Permission[] };
  /** The parts chosen All for (lib/staff-sections.ts); in an entry logged before there were parts, the categories of notification. */
  "set deals with": { email: string; from: string[]; to: string[] };
  "end staff sessions": { email: string; sessions: number };
  /** A key to an outside service pasted into the organisation's Keys page (lib/keys/keys.ts); never the key. */
  "set organisation key": { service: string };
  /** A key the site made for the organisation, such as Postmark's webhook's password (lib/keys/keys.ts); never the key. */
  "make organisation key": { service: string };
  "connect gmail": { email: string };
  "disconnect gmail": { email: string; why: string };
  "block address": { address: string; kind: DeliveryProblem["kind"] };
  "unblock address": { address: string; note: string };
  "set event owner": { eventId: string; owner: string; previous: string | null };
  "set event doc": { eventId: string; url: string | null; previous: string | null };
  /** The WhatsApp community's invite link the waiting room sends (lib/broadcasts/waiting-room.server.ts). */
  "set waiting room link": { link: string };
  /** Someone in the waiting room (`personId`, a waiting_room row), and the message a staff member sent them. */
  "answer in waiting room": { personId: number; messageId: number };
  "let in from waiting room": { personId: number };
  "dismiss from waiting room": { personId: number };
  "nothing to do in waiting room": { personId: number };
  /** A find of the press survey put on /press (lib/press/finds.server.ts), as the piece `coverageId`. */
  "add press find": { findId: number; coverageId: number; title: string; article: string };
  "remove press find": { findId: number; title: string };
  /** A piece on /press edited: each field `changed`, before and after. */
  "edit press piece": { coverageId: number; title: string; changed: Record<string, FieldChange> };
  "remove press piece": { coverageId: number; title: string };
  /** What a find goes on /press with, set by staff before adding it. */
  "edit press find": { findId: number; title: string; changed: Record<string, FieldChange> };
  /** A piece staff found themselves, put on /press by hand. */
  "add press piece": { coverageId: number; title: string; article: string };
  "restore press piece": { coverageId: number; title: string };
  "create mailing": { id: number };
  "schedule mailing": { id: number; recipients: number };
  "reschedule mailing": { id: number; dueAt: string };
  "stop mailing": { id: number; was: MailingState };
  "delete mailing": { id: number };
  "start mailing": { id: number };
  "finish mailing": { id: number };
  "create broadcast": { id: number } & BroadcastTerms;
  "change broadcast consent": { id: number } & BroadcastTerms;
  "submit broadcast template": { id: number; name: string };
  "withdraw broadcast template": { id: number };
  "delete broadcast template": { id: number; name: string };
  "schedule broadcast": { id: number; recipients: number };
  "stop broadcast": { id: number; was: MailingState };
  "resume broadcast": { id: number; copies: number };
  "change broadcast times": { id: number; dueAt: string; finishMinutes: number | null };
  "change rolling broadcast times": { id: number; afterDays: number; endsAt: string | null };
  // By WhatsApp, rejecting the template a scheduled text was on.
  "unschedule broadcast": { id: number; templateId: number };
  "record opt-out": { address: string; list: string; way: string; how: string; replyId?: number };
  "deal with reply": { replyId: number; outcome: "opted-out" | "nothing" };
  "answer reply": { replyId: number; answerId: number };
  /** An emoji put on a reply to a text, or taken away (an empty one). */
  "react to reply": { replyId: number; emoji: string };
  /** A politician's reply to a mailing's letter, and those before it, marked as needing nothing. */
  "nothing to do on letter reply": { replyId: number; letterId: number };
  "answer letter reply": { replyId: number; letterId: number; answerId: number };
};

/** What rows logged earlier may hold beyond AuditDetails: actions no longer logged, and earlier details of some that are. */
type EarlierAuditDetails = {
  // From when a politician gone from Airtable was marked so, and staff could delete them.
  "remove politician": { id: number; name: string };
  "delete politician": { id: number; name: string; airtableId: string };
  // By campaign, before asks; "supports" was a status then.
  "set status": {
    politicianId: number;
    campaign: string;
    status: "signed" | "supports" | null;
    date: string | null;
    note: string;
  };
  "add politician":
    | HandAddedPolitician
    | SyncedMp
    | ({ id: number } & SyncedPolitician & { forename?: string | null; surname?: string | null; city?: string | null });
  "edit politician": HandAddedPolitician | SyncedMp | (PoliticianEdit & { airtableId: string });
  // From when the sync copied every politician from Airtable.
  "apply politician sync": SyncCounts;
  "hold politician sync": SyncCounts;
  "apply held politician sync": { id: number };
  "discard held politician sync": { id: number };
  // Before the sync read every body: the MPs alone.
  "apply MP sync": SyncCounts;
  "hold MP sync": SyncCounts;
  "apply held MP sync": { id: number };
  "discard held MP sync": { id: number };
  "import signatories from Airtable": { matched: number; added: number; alreadySet: number };
  // From the one-off imports of pauseai.info's web form letters and PauseAI's emails from Airtable.
  "import web form letters": { imported: number; skipped: number; alreadyHere: number; noPolitician: number };
  "copy PauseAI emails": { added: number };
  // What a migration took away when "supports" stopped being a status.
  "remove supports status": {
    politicianId: number;
    campaign: string;
    statusDate: string | null;
    note: string;
    updatedBy: string;
    updatedAt: string;
  };
  // Before each count of what went with them was logged.
  "erase supporter": { id: number; reference: string; lumaUsers: number; letters: number } & Partial<
    Omit<ErasureResult, "notCleared"> & { lumaFailed: string[] }
  >;
  "view supporter": { id: number };
};

/** Every action the audit log may hold. */
export type AuditAction = keyof AuditDetails | keyof EarlierAuditDetails;

/** Each action's details as the audit log may hold them: as logged now, or earlier. */
export type StoredAuditDetails = {
  [A in AuditAction]:
    | (A extends keyof AuditDetails ? AuditDetails[A] : never)
    | (A extends keyof EarlierAuditDetails ? EarlierAuditDetails[A] : never);
};

/** An entry of the audit log: an action with its details. */
export type AuditEvent = { [A in AuditAction]: { action: A; details: StoredAuditDetails[A] } }[AuditAction];
