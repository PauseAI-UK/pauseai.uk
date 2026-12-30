import { staffHref } from "@/lib/staff-links";
import { Muted } from "@/components/ui/Text";
import type { OneOffThreadRow } from "@/lib/letters/one-off-emails.server";
import { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import StaffLink from "../ui/StaffLink";
import TestTag from "../ui/TestTag";
import When from "../ui/When";
import { lettersCopy } from "./copy";

const copy = lettersCopy.oneOff;

/** The list's columns, as the style guide orders them: the thread, who's in it, whether a politician answered, its length and when, then where it was read. */
const oneOffColumns: ListColumn<OneOffThreadRow>[] = [
  {
    key: "subject",
    label: copy.columns.subject,
    words: "line",
    cell: (t) => <StaffLink href={staffHref.oneOff(t.id)}>{t.subject || copy.noSubject}</StaffLink>,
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
            <StaffLink href={staffHref.politician(person.id)}>{person.name}</StaffLink>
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
  { key: "when", label: copy.columns.when, short: true, cell: (t) => <When at={t.latestAt} /> },
  { key: "mailbox", label: copy.columns.mailbox, cell: (t) => t.mailboxes.join(", ") },
];

/** A supporter's one-off emails, a card of their page; nothing with none. */
export function OneOffTable({ threads }: { threads: OneOffThreadRow[] }) {
  if (threads.length === 0) return null;
  return (
    <Card title={copy.onPageTitle} id="one-offs">
      <ListTable columns={oneOffColumns} rows={threads} rowKey={(t) => t.id} />
    </Card>
  );
}
