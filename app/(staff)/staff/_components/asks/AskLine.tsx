import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import StaffLink from "../ui/StaffLink";
import { ASK_KINDS } from "@/lib/asks/asks";
import type { Ask } from "@/lib/asks/records.server";
import { staffDateOfDay } from "@/lib/staff-time";
import AnswerWord from "./AnswerWord";
import styles from "../ui/Details.module.css";
import { asksCopy } from "@/lib/asks/copy";

/** What they were asked to do, as a politician's page says it. */
function askedLine(ask: Pick<Ask, "kind">): string {
  return asksCopy.asks.askedThem[ask.kind];
}

/** The ask's title, leading to its page. */
export function AskTitle({ ask }: { ask: Pick<Ask, "slug" | "title"> }) {
  return <StaffLink href={staffHref.ask(ask.slug)}>{ask.title}</StaffLink>;
}

/** An ask as its form previews it, which may not have its date yet. */
type AskShown = Omit<Ask, "date"> & { date: string | null };

/**
 * An ask as a politician's page leads into it: what they were asked to do,
 * then its title, leading to its page but for a preview, whose ask may not
 * exist yet, and after the title its date, kept whole, once a preview has one.
 */
export function AskLead({
  ask,
  linked = true,
  organisation,
}: {
  ask: AskShown;
  linked?: boolean;
  organisation: Organisation;
}) {
  return (
    <>
      <span className={styles.askMeta}>{askedLine(ask)}</span>
      <span>
        {linked ? <AskTitle ask={ask} /> : <span>{ask.title}</span>}
        {ask.date && (
          <>
            {" "}
            <span className={`${styles.askMeta} ${styles.askWhen}`}>· {staffDateOfDay(ask.date, organisation)}</span>
          </>
        )}
      </span>
    </>
  );
}

/**
 * An ask as it shows among a politician's asks once they've said yes:
 * AskLead, and beside it, in a column of its own, their answer, ticked in
 * green, dated the ask's day once it has one.
 */
export function AskPreview({ ask, organisation }: { ask: AskShown; organisation: Organisation }) {
  return (
    <div className={styles.asks}>
      <div className={styles.ask} role="group" aria-label={ask.title}>
        <div className={styles.asked}>
          <AskLead organisation={organisation} ask={ask} linked={false} />
        </div>
        <div className={styles.answer}>
          <AnswerWord status={ASK_KINDS[ask.kind].agreed} />
          {ask.date && <span className={styles.askMeta}>{staffDateOfDay(ask.date, organisation)}</span>}
        </div>
      </div>
    </div>
  );
}
