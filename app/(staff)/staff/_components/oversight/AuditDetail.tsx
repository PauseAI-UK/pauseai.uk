import type { Organisation } from "@/lib/organisations";
import StaffLink from "../ui/StaffLink";
import StaffMember from "../ui/StaffMember";
import type { ReactNode } from "react";
import type { AuditAction, AuditEvent, StoredAuditDetails } from "@/lib/audit-events";
import { staffDateOfDay } from "@/lib/staff-time";
import type { FieldChange } from "@/lib/field-changes";
import { FieldChanges, fieldLabel, fieldValue } from "../politicians/FieldChanges";
import CampaignName from "../CampaignName";
import { importPath } from "@/lib/import-runs";
import { signupUploadPath } from "@/lib/supporters/signup-csv";
import type { LoggedChange, Named } from "@/lib/oversight/audit-log.server";
import { DotParts } from "../ui/Logged";
import { supportersCopy } from "../supporters/copy";
import { politiciansCopy } from "../politicians/copy";
import { emailCopy } from "@/lib/email/copy";
import { permissionNames } from "../accounts/permission-names";
import { oversightCopy } from "@/lib/oversight/copy";
import { asksCopy } from "@/lib/asks/copy";
import { phoneWords } from "@/lib/phone";
import { waitingPersonPath } from "@/lib/broadcasts/waiting-room";

const copy = oversightCopy.changes;

/** What someone could open, by name, or that there was nothing. */
const ticksNamed = (value: unknown): string => permissionNames(value as string[], copy.noPermissions);

/** What someone was on All for, by name, or that there was nothing. */
const partNames = (list: string[]): string => permissionNames(list, copy.noCategories);

/** Someone the entry is about: their name linked to their page while they're here; otherwise the name it gave, or their ID. */
function Who({ named, href, name, id }: { named: Named | null; href: string; name: string; id: unknown }) {
  const shown = named?.name || name || copy.gone(String(named?.id ?? id));
  return named ? <StaffLink href={`${href}/${named.id}`}>{shown}</StaffLink> : <>{shown}</>;
}

/**
 * One logged field, labelled, in words: permissions by name, a count by
 * what it counted, a staff member (`staff`) as StaffMember names them, and
 * the rest as they are.
 */
function Field({ name, value, staff }: { name: string; value: unknown; staff: boolean }) {
  if (typeof value === "number") {
    return (
      <>
        {value} {copy.counts[name]?.(value) ?? name}
      </>
    );
  }
  let shown: ReactNode;
  if (name === "kind") shown = emailCopy.emails.kinds[String(value)] ?? String(value);
  else if (name === "status") shown = asksCopy.statuses[String(value)] ?? String(value);
  else if (name === "from" || name === "to" || name === "permissions") shown = ticksNamed(value);
  else if (name === "changed") return <FieldChanges changed={value as Record<string, FieldChange>} />;
  else if (staff) shown = <StaffMember email={String(value)} />;
  else shown = fieldValue(name, value);
  return (
    <>
      <strong>{fieldLabel(name)}</strong> {shown}
    </>
  );
}

/**
 * What an entry of the audit log says, in words: first whom or what it's
 * about, linked where there's a page, then every other field it logged,
 * labelled, leaving out those with nothing in them (a null date, an empty
 * note).
 */
export default function AuditDetail({ change, organisation }: { change: LoggedChange; organisation: Organisation }) {
  const { fields, parts } = leadOf(change, organisation);
  // Leaving out what has nothing in it: an empty note, a null date, a change of nothing. An empty list
  // says something ("No permissions"), so it stays.
  const empty = (value: unknown) =>
    value === null ||
    value === "" ||
    (typeof value === "object" && !Array.isArray(value) && Object.keys(value as object).length === 0);
  const rest = Object.entries(change.details).filter(([key, value]) => !fields.includes(key) && !empty(value));
  const staff = STAFF_FIELDS[change.action as AuditAction] ?? [];
  return (
    <DotParts>
      {[
        ...parts,
        ...rest.map(([key, value]) => <Field key={key} name={key} value={value} staff={staff.includes(key)} />),
      ]}
    </DotParts>
  );
}

/** The fields an action logs that name a staff member, by their address, beyond what its lead says. */
const STAFF_FIELDS: Partial<Record<AuditAction, string[]>> = {
  "end staff sessions": ["email"],
  "connect gmail": ["email"],
  "disconnect gmail": ["email"],
  "set event owner": ["owner", "previous"],
  "remove supports status": ["updatedBy"],
};

/** What an entry says first, before the rest of its fields: its parts, and the fields they say. */
type Lead = { parts: ReactNode[]; fields: string[] };

/** An entry's lead, from its details as action `A` logs them. */
type LeadOf<A extends AuditAction> = (
  details: StoredAuditDetails[A],
  change: LoggedChange,
  organisation: Organisation,
) => Lead;

const NO_LEAD: Lead = { parts: [], fields: [] };

/** For an action whose fields say it all. */
const none = () => NO_LEAD;

/** About a politician, by the name it gave. */
const politician: LeadOf<"add politician" | "edit politician" | "remove politician" | "delete politician"> = (
  details,
  change,
) => ({
  parts: [
    <Who key="about" named={change.politician} href="/staff/politicians/people" name={details.name} id={details.id} />,
  ],
  fields: ["id", "name"],
});

/** About a politician, and the answer set or cleared. */
const status: LeadOf<"set status"> = (details, change, organisation) => {
  const words =
    details.status === null
      ? politiciansCopy.politician.statusCleared
      : politiciansCopy.politician.statusSet(asksCopy.statuses[details.status] ?? details.status);
  return {
    parts: [
      <Who key="about" named={change.politician} href="/staff/politicians/people" name="" id={details.politicianId} />,
      <>
        {words.before}
        {/* By ask's slug, or, logged before asks, by campaign. */}
        {"ask" in details ? details.ask : <CampaignName slug={details.campaign} />}
        {words.after}
        {details.date && `, ${staffDateOfDay(details.date, organisation)}`}
      </>,
    ],
    fields: ["politicianId", "status", "ask", "campaign", "date"],
  };
};

/** Which note isn't said: only whom it's about. */
const note: LeadOf<"add note" | "edit note" | "delete note"> = (details, change) => ({
  parts: [
    "politicianId" in details ? (
      <Who named={change.politician} href="/staff/politicians/people" name="" id={details.politicianId} />
    ) : (
      <Who named={change.supporter} href="/staff/supporters/people" name="" id={details.supporterId} />
    ),
  ],
  fields: ["noteId", "politicianId", "supporterId"],
});

const savedFilter: LeadOf<"save filter" | "update filter" | "rename filter" | "delete filter"> = (details) => ({
  parts: [copy.savedFilter(details.list, String(details.id))],
  fields: ["id", "list"],
});

/** Logged by a body's import: the held run, on its job's page. */
const heldImport: LeadOf<"apply held politician import" | "discard held politician import"> = (details) => ({
  parts: [
    <StaffLink key="run" href={importPath(details.job)}>
      {copy.run(String(details.id))}
    </StaffLink>,
  ],
  fields: ["id", "job"],
});

/** Logged by the copy from Airtable, or before it read every body, the MP sync: their runs are gone, so no link. */
const heldSync: LeadOf<
  "apply held politician sync" | "discard held politician sync" | "apply held MP sync" | "discard held MP sync"
> = (details) => ({
  parts: [copy.run(String(details.id))],
  fields: ["id"],
});

const account: LeadOf<"add staff account" | "remove staff account"> = (details) => ({
  parts: [<StaffMember key="email" email={details.email} />],
  fields: ["email"],
});

const address: LeadOf<"block address" | "unblock address" | "record opt-out"> = (details) => ({
  parts: [details.address],
  fields: ["address"],
});

/** About a politician, and the address added to or removed from theirs. */
const politicianAddress: LeadOf<"add politician address" | "remove politician address"> = (details, change) => ({
  parts: [
    <Who key="about" named={change.politician} href="/staff/politicians/people" name="" id={details.politicianId} />,
    details.address,
  ],
  fields: ["politicianId", "address"],
});

/**
 * About someone in the waiting room, by their WhatsApp name or else their
 * number, linked to their row while they're here, and for an answer, to the
 * message it sent.
 */
const waitingPerson: LeadOf<
  "answer in waiting room" | "let in from waiting room" | "dismiss from waiting room" | "nothing to do in waiting room"
> = (details, change, organisation) => {
  const person = change.waiting;
  const shown = person && (person.name || phoneWords(person.number, organisation.country));
  return {
    parts: [
      person ? (
        <StaffLink
          key="about"
          href={waitingPersonPath(person.id, "messageId" in details ? details.messageId : undefined)}
        >
          {shown}
        </StaffLink>
      ) : (
        copy.gone(String(details.personId))
      ),
    ],
    fields: ["personId", "messageId"],
  };
};

/** Each action's lead: whom or what it's about, linked where there's a page. */
const LEADS: { [A in AuditAction]: LeadOf<A> } = {
  "set status": status,
  "add politician": politician,
  "edit politician": politician,
  "remove politician": politician,
  "delete politician": politician,
  "add politician address": politicianAddress,
  "remove politician address": politicianAddress,
  "view supporter": (details, change) => ({
    parts: [<Who key="about" named={change.supporter} href="/staff/supporters/people" name="" id={details.id} />],
    fields: ["id"],
  }),
  "add note": note,
  "edit note": note,
  "delete note": note,
  "save filter": savedFilter,
  "update filter": savedFilter,
  "rename filter": savedFilter,
  "delete filter": savedFilter,
  "erase supporter": (details) => ({ parts: [copy.gone(String(details.id))], fields: ["id"] }),
  "apply held politician sync": heldSync,
  "discard held politician sync": heldSync,
  "apply held MP sync": heldSync,
  "discard held MP sync": heldSync,
  "apply held politician import": heldImport,
  "discard held politician import": heldImport,
  "add staff account": account,
  "set staff permissions": (details) => ({
    parts: [
      <StaffMember key="email" email={details.email} />,
      `${ticksNamed(details.from)} → ${ticksNamed(details.to)}`,
    ],
    fields: ["email", "from", "to"],
  }),
  "remove staff account": account,
  "set deals with": (details) => ({
    parts: [<StaffMember key="email" email={details.email} />, `${partNames(details.from)} → ${partNames(details.to)}`],
    fields: ["email", "from", "to"],
  }),
  "block address": address,
  "unblock address": address,
  "record opt-out": address,
  "apply politician sync": none,
  "hold politician sync": none,
  "apply MP sync": none,
  "hold MP sync": none,
  "apply politician import": none,
  "hold politician import": none,
  "import ControlAI letter": none,
  "import web form letters": none,
  "import sign-ups": (details) => ({
    parts: [
      <StaffLink key="upload" href={signupUploadPath(details.uploadId)}>
        {supportersCopy.signupUpload.uploads.title}
      </StaffLink>,
    ],
    fields: ["uploadId"],
  }),
  "import signatories from Airtable": none,
  "copy PauseAI emails": none,
  "remove supports status": none,
  "add ask": none,
  "edit ask": none,
  "delete ask": none,
  "add campaign": none,
  "edit campaign": none,
  "delete campaign": none,
  "add conference": none,
  "edit conference": none,
  "decide conference place": none,
  "decide conference bed": none,
  "end staff sessions": none,
  "set organisation key": none,
  "connect gmail": none,
  "disconnect gmail": none,
  "set event owner": none,
  "set event doc": none,
  "set waiting room link": none,
  "answer in waiting room": waitingPerson,
  "let in from waiting room": waitingPerson,
  "dismiss from waiting room": waitingPerson,
  "nothing to do in waiting room": waitingPerson,
  "add press find": none,
  "remove press find": none,
  "edit press piece": none,
  "remove press piece": none,
  "add press piece": none,
  "edit press find": none,
  "restore press piece": none,
  "create mailing": none,
  "schedule mailing": none,
  "reschedule mailing": none,
  "stop mailing": none,
  "delete mailing": none,
  "start mailing": none,
  "finish mailing": none,
  "create broadcast": none,
  "change broadcast consent": none,
  "submit broadcast template": none,
  "withdraw broadcast template": none,
  "delete broadcast template": none,
  "schedule broadcast": none,
  "stop broadcast": none,
  "resume broadcast": none,
  "change broadcast times": none,
  "change rolling broadcast times": none,
  "unschedule broadcast": none,
  "deal with reply": none,
  "answer reply": none,
  "react to reply": none,
  "nothing to do on letter reply": none,
  "answer letter reply": none,
  "download supporters": none,
  "download blocked emails": none,
  "download letters": none,
  "download conference sign-ups": none,
};

/**
 * An entry's lead, its details taken to be as its action logs them; none
 * for an action not known here, which the log may still hold.
 */
function leadOf(change: LoggedChange, organisation: Organisation): Lead {
  return Object.hasOwn(LEADS, change.action)
    ? leadOfEvent(change as unknown as AuditEvent, change, organisation)
    : NO_LEAD;
}

/** The lead an entry's action gives, from its details: generic in the action, so each meets its own. */
function leadOfEvent<A extends AuditAction>(
  event: { action: A; details: StoredAuditDetails[A] },
  change: LoggedChange,
  organisation: Organisation,
) {
  const lead: LeadOf<A> = LEADS[event.action];
  return lead(event.details, change, organisation);
}
