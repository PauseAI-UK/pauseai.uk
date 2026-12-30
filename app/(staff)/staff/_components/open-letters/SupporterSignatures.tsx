import type { Organisation } from "@/lib/organisations";
import type { SupporterSignature } from "@/lib/open-letters/records.server";
import { staffDate } from "@/lib/staff-time";
import { FORMS } from "@/lib/supporters/forms";
import { Card } from "../ui/Grid";
import { ListTable, type ListColumn } from "../ui/ListFrame";
import { openLettersCopy as copy } from "./copy";

const columns = (organisation: Organisation): ListColumn<SupporterSignature>[] => [
  { key: "at", label: copy.columns.at, short: true, cell: (s) => staffDate(s.at, organisation) },
  { key: "letter", label: copy.columns.letter, cell: (s) => FORMS[s.form].name },
  { key: "role", label: copy.columns.role, short: true, cell: (s) => copy.roles[s.role] },
  { key: "college", label: copy.columns.college, cell: (s) => s.college ?? copy.noCollege },
  { key: "shown", label: copy.columns.shown, short: true, cell: (s) => (s.showName ? copy.shown : copy.notShown) },
];

/** The open letters a supporter has signed, a card of their page, newest first; nothing for someone who's signed none. */
export default function SupporterSignatures({
  signatures,
  organisation,
}: {
  signatures: SupporterSignature[];
  organisation: Organisation;
}) {
  if (signatures.length === 0) return null;
  return (
    <Card title={copy.title} id="open-letters">
      <ListTable columns={columns(organisation)} rows={signatures} rowKey={(s) => `${s.form} ${s.at.toISOString()}`} />
    </Card>
  );
}
