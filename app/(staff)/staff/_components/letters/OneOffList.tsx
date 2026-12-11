import type { Organisation } from "@/lib/organisations";
import { Muted } from "@/components/ui/Text";
import type { OneOffThreadRow } from "@/lib/letters/one-off-emails.server";
import { staffTime } from "@/lib/staff-time";
import { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import TestTag from "../ui/TestTag";
import { lettersCopy } from "./copy";

const PATH = "/staff/politicians/correspondence/one-off";
const copy = lettersCopy.oneOff;

/** The list's columns, as the style guide orders them: the thread, who's in it, whether a politician answered, its length and when, then where it was read. */
const oneOffColumns = (organisation: Organisation): ListColumn<OneOffThreadRow>[] => [
  {
    key: "subject",
    label: copy.columns.subject,
    words: "line",
    cell: (t) => <StaffLink href={`${PATH}/${t.id}`}>{t.subject || copy.noSubject}</StaffLink>,
  },
  {
    key: "politician",
    label: copy.columns.politician,
    words: "name",
    cell: (t) =>
      t.people.length === 0 ? (
        <Muted>{copy.noPolitician}</Muted>
      ) : (
        t.people.map((person) => (
          <div key={person.id}>
            <StaffLink href={`/staff/politicians/people/${person.id}`}>{person.name}</StaffLink>
            <TestTag isTest={person.isTest} />
          </div>
        ))
      ),
  },
  { key: "participants", label: copy.columns.participants, cell: (t) => t.participants.join(", ") },
  {
    key: "answered",
    label: copy.columns.answered,
    short: true,
    cell: (t) => (t.answered ? copy.answers.yes : copy.answers.no),
  },
  { key: "messages", label: copy.columns.messages, short: true, cell: (t) => t.messages },
  { key: "when", label: copy.columns.when, short: true, cell: (t) => staffTime(t.latestAt, organisation) },
  { key: "mailbox", label: copy.columns.mailbox, cell: (t) => t.mailboxes.join(", ") },
];

/** A supporter's one-off emails, a card of their page; nothing with none. */
export function OneOffTable({ threads, organisation }: { threads: OneOffThreadRow[]; organisation: Organisation }) {
  if (threads.length === 0) return null;
  return (
    <Card title={copy.onPageTitle} id="one-offs">
      <ListTable columns={oneOffColumns(organisation)} rows={threads} rowKey={(t) => t.id} />
    </Card>
  );
}
