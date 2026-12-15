import { monthsAndYears, type DatedGroup } from "@/lib/dated-groups";
import type { AskWithCounts } from "./summaries.server";
import { localeOf, type Organisation } from "@/lib/organisations";
import { staffDateOfDay, staffDayTime } from "@/lib/staff-time";
import { asksCopy } from "./copy";
import { ASK_KINDS } from "./asks";

const month = (day: string, year: boolean, organisation: Organisation) =>
  new Date(day).toLocaleDateString(localeOf(organisation), {
    month: "short",
    year: year ? "numeric" : undefined,
    timeZone: "UTC",
  });

/**
 * When an ask is or ran, in words. An event's day, a real date people need. A
 * letter runs over a time, so its months: from its first letter to its last, or
 * with none on record the month typed for it.
 */
export function askPeriod(ask: AskWithCounts, organisation: Organisation): string {
  if (ASK_KINDS[ask.kind].date === "day") return staffDateOfDay(ask.date, organisation);
  const { firstLetter: first, lastLetter: last } = ask;
  if (!first || !last) return month(ask.date, true, organisation);
  if (first.slice(0, 7) === last.slice(0, 7)) return month(first, true, organisation);
  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  return `${month(first, !sameYear, organisation)}–${month(last, true, organisation)}`;
}

/** What they were asked to do, then when, as the list of asks has it over a title. */
export function askedWhen(ask: AskWithCounts, organisation: Organisation): string {
  return `${asksCopy.asks.askedTo[ask.kind]} · ${askPeriod(ask, organisation)}`;
}

/** The day an ask last moved, for ordering: the last letter of one that runs from its start, or else the day typed for it. */
const lastDay = (ask: AskWithCounts) => (ASK_KINDS[ask.kind].date === "start" && ask.lastLetter) || ask.date;

/**
 * The asks list's groups, as their dates mean different things: Coming up, of
 * events today in the organisation's zone or later, a day to work towards, soonest first;
 * then the rest, a day going by, under their months and years
 * (monthsAndYears).
 */
export function askGroups(asks: AskWithCounts[], now: Date, organisation: Organisation): DatedGroup<AskWithCounts>[] {
  const today = staffDayTime(now, organisation).day;
  const isComing = (ask: AskWithCounts) => ASK_KINDS[ask.kind].date === "day" && ask.date >= today;
  const coming = asks.filter(isComing).sort((a, b) => a.date.localeCompare(b.date));
  return [
    ...(coming.length > 0 ? [{ key: "coming", heading: asksCopy.asks.comingUp, items: coming }] : []),
    ...monthsAndYears(
      asks.filter((ask) => !isComing(ask)),
      lastDay,
      now,
      organisation,
    ),
  ];
}
