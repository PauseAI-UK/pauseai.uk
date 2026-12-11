import type { Organisation } from "@/lib/organisations";
import type { ReactNode } from "react";
import Tag from "@/components/ui/Tag";
import { Muted } from "@/components/ui/Text";
import { monthsAndYears } from "@/lib/dated-groups";
import { now } from "@/lib/now";
import type { CorrespondenceThread, ThreadStep } from "@/lib/politicians/threads";
import { staffDate } from "@/lib/staff-time";
import styles from "./PoliticianCorrespondence.module.css";
import Empty from "../ui/Empty";
import StaffLink from "../ui/StaffLink";
import { statusOf } from "../letters/LetterStatus";
import { politiciansCopy } from "./copy";
import { lettersCopy } from "../letters/copy";

const copy = politiciansCopy.politician.correspondence;

/** How many threads show before the fold opens the rest. */
const SHOWN = 8;

/** One step of a thread, in words: who, a supporter never by name, whether they began it or replied, and the day. */
function words(step: ThreadStep, first: boolean, organisation: Organisation): string {
  const date = staffDate(step.at, organisation);
  if (step.auto) return copy.auto(date);
  if (step.who === "us") return first ? copy.sent(date) : copy.usReplied(date);
  const name = step.who === "supporter" ? lettersCopy.letters.constituent : (step.name ?? copy.office);
  return first ? copy.wrote(name, date) : copy.replied(name, date);
}

function Thread({ thread, organisation }: { thread: CorrespondenceThread; organisation: Organisation }) {
  return (
    <li>
      <StaffLink href={thread.href}>{thread.title || lettersCopy.oneOff.noSubject}</StaffLink>{" "}
      <Tag>{lettersCopy.allLetters.topicKinds[thread.kind]}</Tag>
      {thread.status && <Muted> · {statusOf(thread.status)}</Muted>}
      <div className={styles.trail}>
        {thread.steps.map((step, i) => (
          <span key={i} data-reply={(step.who === "them" && !step.auto) || undefined}>
            {words(step, i === 0, organisation)}
          </span>
        ))}
        {thread.noReply && <span>{copy.noReply}</span>}
      </div>
    </li>
  );
}

/**
 * A politician's letters and one-off threads, under their months and years,
 * each its title, leading to its page, and a line of who wrote and when, a
 * real reply stronger than the rest. Past the newest few, a fold opens the rest in place.
 */
export default function PoliticianCorrespondence({
  threads,
  organisation,
}: {
  threads: CorrespondenceThread[];
  organisation: Organisation;
}) {
  if (threads.length === 0) return <Empty>{copy.none}</Empty>;
  const when = (thread: CorrespondenceThread) => thread.at.toISOString();
  const today = now();
  const shown = monthsAndYears(threads.slice(0, SHOWN), when, today, organisation);
  const groups = (list: typeof shown, continued?: string): ReactNode =>
    list.map((group) => (
      <div key={group.key} className={styles.group}>
        {group.key !== continued && <h3>{group.heading}</h3>}
        <ul>
          {group.items.map((thread) => (
            <Thread organisation={organisation} key={thread.key} thread={thread} />
          ))}
        </ul>
      </div>
    ));
  return (
    <div className={styles.threads}>
      {groups(shown)}
      {threads.length > SHOWN && (
        <details className={styles.more}>
          <summary>{copy.all(threads.length)}</summary>
          <div className={styles.threads}>
            {groups(monthsAndYears(threads.slice(SHOWN), when, today, organisation), shown[shown.length - 1].key)}
          </div>
        </details>
      )}
    </div>
  );
}
