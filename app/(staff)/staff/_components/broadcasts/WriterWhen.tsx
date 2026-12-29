"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { toGoing } from "@/lib/broadcasts/broadcasts";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { eventsLastDay, firstAfter, type AfterWhat } from "@/lib/broadcasts/rolling";
import type { WrittenBroadcast } from "@/lib/broadcasts/written.server";
import { today } from "@/lib/calendar-days";
import { now } from "@/lib/now";
import type { SupporterChoices } from "@/lib/supporters/records.server";
import { DueSection } from "../mailings/DraftWriter";
import Strip from "../ui/Strip";
import { DraftFinish } from "./BroadcastTimes";
import { HowItGoes, RollingRows } from "./RollingTimes";
import type { Changes } from "./useBroadcastDraft";

const copy = broadcastsCopy.broadcastPages;

/** How long WhatsApp can take to approve a template: a text due sooner than this, on one it hasn't, is warned of it. */
const APPROVAL_MS = 24 * 60 * 60 * 1000;

/** What says when a draft goes, of what its page can change. */
type Times = Pick<Changes, "dueAt" | "finishMinutes" | "afterDays" | "afterWhat" | "endsOn">;

/**
 * When a draft goes: once, at a time, with when it stops trying; or rolling,
 * some days after each person joins or signs up, until a last day.
 */
export default function WriterWhen({
  draft,
  values,
  rolling,
  offered,
  events,
  unapproved,
  change,
}: {
  draft: WrittenBroadcast;
  values: Times;
  /** Keeping on adding people: its days, and what they count from; null for one that goes once. */
  rolling: { afterDays: number; afterWhat: AfterWhat } | null;
  /** What its days can count from, by its filters. */
  offered: AfterWhat[];
  /** The events an event message is to those going to. */
  events: SupporterChoices["events"];
  /** Whether WhatsApp has still to approve any of its words. */
  unapproved: boolean;
  change: (changes: Partial<Times>) => void;
}) {
  const organisation = useOrganisation();
  const eventMessage = toGoing(draft);
  // An event message, made rolling, adds no one after its events: its last day starts as their last day.
  const eventsEnd = eventMessage ? eventsLastDay(events, today(organisation.timeZone), organisation) : null;
  // A change to whether it keeps adding people says all three of its parts, as the save takes them together.
  const changeRolling = (changes: Partial<Pick<Times, "afterDays" | "afterWhat" | "endsOn">>) =>
    change({ afterDays: values.afterDays, afterWhat: values.afterWhat, endsOn: values.endsOn, ...changes });
  return (
    <>
      <HowItGoes
        rolling={Boolean(rolling)}
        onChange={(on) =>
          // Starting to keep adding people: a day after what its kind of broadcast counts from, which its
          // filters always offer, with no finish, as it ends on a day: an event message's events' last.
          on
            ? change({
                afterDays: 1,
                afterWhat: firstAfter(draft),
                endsOn: values.endsOn ?? eventsEnd,
                finishMinutes: null,
              })
            : changeRolling({ afterDays: null, afterWhat: null, endsOn: null })
        }
      />
      {rolling ? (
        <RollingRows
          afterDays={rolling.afterDays}
          afterWhat={rolling.afterWhat}
          lastDay={values.endsOn}
          offered={offered}
          events={events.map((event) => event.name)}
          onChange={({ lastDay: endsOn, ...changes }) =>
            changeRolling({ ...changes, ...(endsOn !== undefined && { endsOn }) })
          }
        />
      ) : (
        <>
          <DueSection dueAt={values.dueAt} onChange={(dueAt) => change({ dueAt })} />
          {/* Once it has a time: when it stops trying, which moves with it. */}
          {values.dueAt && (
            <DraftFinish
              dueAt={values.dueAt}
              finishMinutes={values.finishMinutes}
              onChange={(finishMinutes) => change({ finishMinutes })}
            />
          )}
        </>
      )}
      {/* An event message with no last day goes on after its events, to those who sign up too late. */}
      {rolling && eventMessage && !values.endsOn && <Strip tone="amber">{copy.rolling.noEndForEvent}</Strip>}
      {/* A text WhatsApp hasn't approved, either version of it, due sooner than it may take to: a rolling one
          starts as it's scheduled. */}
      {unapproved &&
        (rolling || (values.dueAt && new Date(values.dueAt).getTime() - now().getTime() < APPROVAL_MS)) && (
          <Strip tone="amber">{copy.approvalSoon}</Strip>
        )}
    </>
  );
}
