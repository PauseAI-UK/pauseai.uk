import Marked from "@/components/ui/Marked";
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
import type { Linked, LoggedChange, Named } from "@/lib/oversight/audit-log.server";
import type { CampaignTitles } from "@/lib/server/audit.server";
import { accountHref } from "@/lib/accounts/list-search";
import { DotParts } from "../ui/Logged";
import { PAST_IMPORTS } from "@/lib/supporters/shared-copy";
import { politiciansCopy } from "../politicians/copy";
import { emailCopy } from "@/lib/email/copy";
import { permissionNames } from "../accounts/permission-names";
import { oversightCopy } from "@/lib/oversight/copy";
import { recordedAnswerWord } from "@/lib/asks/copy";
import { phoneWords } from "@/lib/phone";
import { waitingPersonPath } from "@/lib/broadcasts/waiting-room";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";

const copy = oversightCopy.changes;

/** A block's kind in words, by what its entry recorded as text: one not here is shown as recorded. */
const BLOCK_KIND_WORDS: Partial<Record<string, string>> = emailCopy.emails.kinds;

/** What someone could open, by name, or that there was nothing. */
const ticksNamed = (value: unknown): string => permissionNames(value as string[], copy.noPermissions);

/** What someone was on All for, by name, or that there was nothing. */
const partNames = (list: string[]): string => permissionNames(list, copy.noCategories);

/** Someone the entry is about: their name linked to their page while they're here; otherwise the name it gave, or their ID. */
function Who({ named, href, name, id }: { named?: Named | null; href: string; name: string; id: unknown }) {
  const shown = named?.name || name || copy.gone(String(named?.id ?? id));
  return named ? <StaffLink href={`${href}/${named.id}`}>{shown}</StaffLink> : <>{shown}</>;
}

/**
 * One logged field, labelled, in words: permissions by name, a count by
 * what it counted, a staff member (`staff`) as StaffMember names them, and
 * the rest as they are.
 */
function Field({
  name,
  value,
  staff,
  titles,
}: {
  name: string;
  value: unknown;
  staff: boolean;
  titles: CampaignTitles;
}) {
  if (typeof value === "number") {
    return (
      <>
        {value} {copy.counts[name]?.(value) ?? name}
      </>
    );
  }
  let shown: ReactNode;
  if (name === "kind") shown = BLOCK_KIND_WORDS[String(value)] ?? String(value);
  else if (name === "status") shown = recordedAnswerWord(String(value));
  else if (name === "from" || name === "to" || name === "permissions") shown = ticksNamed(value);
  else if (name === "changed")
    return <FieldChanges changed={value as Record<string, FieldChange>} campaignTitles={titles} />;
  else if (staff) shown = <StaffMember email={String(value)} />;
  else shown = fieldValue(name, value, titles);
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
        ...rest.map(([key, value]) => (
          <Field key={key} name={key} value={value} staff={staff.includes(key)} titles={change.campaignTitles} />
        )),
      ]}
    </DotParts>
  );
}

/**
 * The fields an action logs that name a staff member, by their address, beyond what its lead says. Partial, as
 * most actions log none, and an action not here names no one.
 */
const STAFF_FIELDS: Partial<Record<AuditAction, string[]>> = {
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
  const { status: answer } = details;
  return {
    parts: [
      <Who key="about" named={change.politician} href="/staff/politicians/people" name="" id={details.politicianId} />,
      <>
        <Marked
          words={answer === null ? politiciansCopy.politician.statusCleared : politiciansCopy.politician.statusSet}
          parts={{
            ...(answer === null ? {} : { answer: () => recordedAnswerWord(answer) }),
            // By ask's slug, or, logged before asks, by campaign.
            ask: () =>
              "ask" in details ? (
                details.ask
              ) : (
                <CampaignName slug={details.campaign} title={change.campaignTitles[details.campaign]} />
              ),
          }}
        />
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

/** A staff member, linked to their account's page while they have one. */
function AccountLink({ email, change }: { email: string; change: LoggedChange }) {
  const member = <StaffMember email={email} />;
  return change.linked ? <StaffLink href={accountHref(email)}>{member}</StaffLink> : member;
}

const account: LeadOf<"add staff account" | "remove staff account" | "end staff sessions"> = (details, change) => ({
  parts: [<AccountLink key="email" email={details.email} change={change} />],
  fields: ["email"],
});

/**
 * What an entry is about beyond whom (Linked), linked to its page (`path`)
 * while it's here: by `logged`, the name the entry gave it, as it was then,
 * where it gave one, else by its name now; gone, by `gone`.
 */
function linkedPart(change: LoggedChange, path: (linked: Linked) => string, gone: string, logged?: string): ReactNode {
  const { linked } = change;
  return linked ? (
    <StaffLink key="about" href={path(linked)}>
      {logged ?? linked.name}
    </StaffLink>
  ) : (
    gone
  );
}

const mailing: LeadOf<
  | "create mailing"
  | "schedule mailing"
  | "reschedule mailing"
  | "stop mailing"
  | "delete mailing"
  | "start mailing"
  | "finish mailing"
> = (details, change) => ({
  parts: [linkedPart(change, (linked) => `/staff/politicians/mailings/${linked.id}`, copy.gone(String(details.id)))],
  fields: ["id"],
});

const broadcast: LeadOf<
  | "create broadcast"
  | "change broadcast consent"
  | "submit broadcast template"
  | "withdraw broadcast template"
  | "delete broadcast template"
  | "schedule broadcast"
  | "stop broadcast"
  | "resume broadcast"
  | "change broadcast times"
  | "change rolling broadcast times"
  | "unschedule broadcast"
> = (details, change) => ({
  parts: [linkedPart(change, (linked) => `/staff/supporters/broadcasts/${linked.id}`, copy.gone(String(details.id)))],
  fields: ["id"],
});

/** The conversation with a copy of a broadcast, by whom the reply is from. */
const conversation = (linked: Linked) => `/staff/supporters/broadcasts/${linked.id}/${linked.in}`;

/** A link to a conversation or thread, in the words the pages that list them use (`words`). */
const onward = (href: string, words: string) => (
  <StaffLink key="onward" href={href}>
    {words}
  </StaffLink>
);

/**
 * A reply to a broadcast, as a broadcast's page lists its copies: whom it's
 * from, linked to their page while they're a supporter, then Thread → to the
 * conversation.
 */
const broadcastReply: LeadOf<"deal with reply" | "answer reply" | "react to reply"> = (
  details,
  change,
  organisation,
) => ({
  parts: change.linked
    ? [
        <Who
          key="about"
          named={change.linked.who}
          href="/staff/supporters/people"
          // A texted copy's address, written as staff pages write a number; an email's as it is.
          name={phoneWords(change.linked.name, organisation.country)}
          id=""
        />,
        onward(conversation(change.linked), broadcastsCopy.broadcastPages.threadLink),
      ]
    : [copy.gone(String(details.replyId))],
  fields: ["replyId", "answerId"],
});

/**
 * A politician's reply to a mailing's letter, as a mailing's page lists its
 * letters: the politician, linked to their page, then Letter → to the letter's.
 */
const letterReply: LeadOf<"nothing to do on letter reply" | "answer letter reply"> = (details, change) => ({
  parts: change.linked
    ? [
        <Who key="about" named={change.linked.who} href="/staff/politicians/people" name={change.linked.name} id="" />,
        onward(
          `/staff/politicians/mailings/${change.linked.id}/letters/${change.linked.in}`,
          staffVocabulary.theLetter,
        ),
      ]
    : [copy.gone(String(details.letterId))],
  fields: ["replyId", "letterId", "answerId"],
});

const ask: LeadOf<"add ask" | "edit ask" | "delete ask"> = (details, change) => ({
  parts: [linkedPart(change, (linked) => `/staff/politicians/asks/${linked.id}`, details.title, details.title)],
  fields: ["slug", "title"],
});

const campaign: LeadOf<"add campaign" | "edit campaign" | "delete campaign"> = (details, change) => ({
  parts: [linkedPart(change, (linked) => `/staff/supporters/campaigns/${linked.id}`, details.title, details.title)],
  fields: ["slug", "title"],
});

const conferenceHref = (linked: Linked) => `/staff/outreach/conferences/${linked.id}`;

const conference: LeadOf<"add conference" | "edit conference"> = (details, change) => ({
  parts: [linkedPart(change, conferenceHref, details.name, details.name)],
  fields: ["slug", "name"],
});

const conferenceDecision: LeadOf<"decide conference place"> = (details, change) => ({
  parts: [linkedPart(change, conferenceHref, details.slug)],
  fields: ["slug"],
});

/**
 * A decision on a bed: the conference, then who signed up, linked to their
 * page while they're a supporter; else the sign-up by its ID, which isn't a count.
 */
const bedDecision: LeadOf<"decide conference bed"> = (details, change) => ({
  parts: [
    linkedPart(change, conferenceHref, details.slug),
    change.linked?.who ? (
      <Who key="who" named={change.linked.who} href="/staff/supporters/people" name="" id={details.signup} />
    ) : (
      <>
        <strong>{fieldLabel("signup")}</strong> {copy.gone(String(details.signup))}
      </>
    ),
  ],
  fields: ["slug", "signup"],
});

const event: LeadOf<"set event owner" | "set event doc"> = (details, change) => ({
  parts: [linkedPart(change, (linked) => `/staff/outreach/events/${encodeURIComponent(linked.id)}`, details.eventId)],
  fields: ["eventId"],
});

const address: LeadOf<"block address" | "unblock address"> = (details) => ({
  parts: [details.address],
  fields: ["address"],
});

/** The address opted out, and, for one recorded from a reply, the conversation it was in. */
const optOut: LeadOf<"record opt-out"> = (details, change) => ({
  parts: [
    details.address,
    ...(change.linked ? [onward(conversation(change.linked), broadcastsCopy.broadcastPages.threadLink)] : []),
  ],
  fields: ["address", "replyId"],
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
 * About someone in the waiting room, while they're here, as a reply is: by
 * their WhatsApp name or else their number, linked to their page once
 * they're a supporter, then Thread → to their row, and for an answer, to the
 * message it sent.
 */
const waitingPerson: LeadOf<
  | "answer in waiting room"
  | "let in from waiting room"
  | "dismiss from waiting room"
  | "message from own WhatsApp in waiting room"
  | "nothing to do in waiting room"
> = (details, change, organisation) => {
  const person = change.waiting;
  if (!person) return { parts: [copy.gone(String(details.personId))], fields: ["personId", "messageId"] };
  const shown = person.name || phoneWords(person.number, organisation.country);
  return {
    parts: [
      <Who
        key="about"
        named={person.supporter === null ? null : { id: person.supporter, name: shown }}
        href="/staff/supporters/people"
        name={shown}
        id=""
      />,
      onward(
        waitingPersonPath(person.id, "messageId" in details ? details.messageId : undefined),
        broadcastsCopy.broadcastPages.threadLink,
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
  "set staff permissions": (details, change) => ({
    parts: [
      <AccountLink key="email" email={details.email} change={change} />,
      `${ticksNamed(details.from)} → ${ticksNamed(details.to)}`,
    ],
    fields: ["email", "from", "to"],
  }),
  "remove staff account": account,
  "set deals with": (details, change) => ({
    parts: [
      <AccountLink key="email" email={details.email} change={change} />,
      `${partNames(details.from)} → ${partNames(details.to)}`,
    ],
    fields: ["email", "from", "to"],
  }),
  "block address": address,
  "unblock address": address,
  "record opt-out": optOut,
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
        {PAST_IMPORTS}
      </StaffLink>,
    ],
    fields: ["uploadId"],
  }),
  "import signatories from Airtable": none,
  "copy PauseAI emails": none,
  "remove supports status": none,
  "add ask": ask,
  "edit ask": ask,
  "delete ask": ask,
  "add campaign": campaign,
  "edit campaign": campaign,
  "delete campaign": campaign,
  "add conference": conference,
  "edit conference": conference,
  "decide conference place": conferenceDecision,
  "decide conference bed": bedDecision,
  "end staff sessions": account,
  "set organisation key": none,
  "make organisation key": none,
  "connect gmail": none,
  "disconnect gmail": none,
  "set event owner": event,
  "set event doc": event,
  "set waiting room link": none,
  "answer in waiting room": waitingPerson,
  "let in from waiting room": waitingPerson,
  "dismiss from waiting room": waitingPerson,
  "message from own WhatsApp in waiting room": waitingPerson,
  "nothing to do in waiting room": waitingPerson,
  "add press find": none,
  "remove press find": none,
  "edit press piece": none,
  "remove press piece": none,
  "add press piece": none,
  "edit press find": none,
  "restore press piece": none,
  "create mailing": mailing,
  "schedule mailing": mailing,
  "reschedule mailing": mailing,
  "stop mailing": mailing,
  "delete mailing": mailing,
  "start mailing": mailing,
  "finish mailing": mailing,
  "create broadcast": broadcast,
  "change broadcast consent": broadcast,
  "submit broadcast template": broadcast,
  "withdraw broadcast template": broadcast,
  "delete broadcast template": broadcast,
  "schedule broadcast": broadcast,
  "stop broadcast": broadcast,
  "resume broadcast": broadcast,
  "change broadcast times": broadcast,
  "change rolling broadcast times": broadcast,
  "unschedule broadcast": broadcast,
  "deal with reply": broadcastReply,
  "answer reply": broadcastReply,
  "react to reply": broadcastReply,
  "nothing to do on letter reply": letterReply,
  "answer letter reply": letterReply,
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
