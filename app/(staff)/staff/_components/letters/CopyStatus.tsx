// How copies of something sent to many went, in their states
// (lib/letters/copy-states.ts): each copy's one tag, and the counts of each state,
// in the colours of their tags (docs/staff-pages.md, "Status colours").
import Tag from "@/components/ui/Tag";
import {
  DIDNT_GO,
  STATE_TONES,
  STILL_TO_GO,
  type CountedState,
  type StateTone,
  type TaggedState,
} from "@/lib/letters/copy-states";
import type { Count } from "../ui/Counts";
import { lettersCopy } from "./copy";

const words = lettersCopy.copyStates;

/** A group of counts, its total before them. */
export type CountGroup = { key: string; label: string; counts: Count[] };

/** A count of each of `keys`, its states, from how many are in each, in the colour of their tags. */
export function stateCounts<K extends CountedState>(states: Record<K, number>, keys: K[]): Count[] {
  return keys.map((key) => ({ key, n: states[key], label: words.counts[key], tone: STATE_TONES[key] ?? "grey" }));
}

/**
 * Counts in groups, each under its total: those still to go (STILL_TO_GO),
 * first while there are any, then those that went, then those that didn't
 * (DIDNT_GO).
 */
export function wentAndGone(counts: Count[]): CountGroup[] {
  const went = (count: Count) => !DIDNT_GO.has(count.key) && !STILL_TO_GO.has(count.key);
  return [
    { key: "to-go", label: words.groups.toGo, counts: counts.filter((count) => STILL_TO_GO.has(count.key)) },
    { key: "went", label: words.groups.went, counts: counts.filter(went) },
    { key: "gone", label: words.groups.gone, counts: counts.filter((count) => DIDNT_GO.has(count.key)) },
  ];
}

/** The tags' words with a why (copyStates.tags), by any state and why, as only some whys have words of their own. */
const WHY_WORDS: Partial<Record<string, string>> = words.tags;

/** A copy's one tag: its state's words, with why where it has one, in its state's colour. */
export function copyStatus({ state, why }: { state: TaggedState; why: string | null }): {
  words: string;
  tone?: StateTone;
} {
  return { words: WHY_WORDS[`${state}:${why}`] ?? words.tags[state], tone: STATE_TONES[state] };
}

/** Where a copy stands, as one tag (copyStatus). */
export function CopyStatus({ copyOf }: { copyOf: { state: TaggedState; why: string | null } }) {
  const { words, tone } = copyStatus(copyOf);
  return <Tag tone={tone}>{words}</Tag>;
}
