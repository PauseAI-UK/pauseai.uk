import { civicrmContactHref } from "@/lib/supporters/civicrm-links";
import type { Problem, ProblemValue, ProblemValues } from "@/lib/problems";

// The links a problem's line on a job's page gives, to where staff fix what
// it's about, written from the IDs kept in its values.

/** A link on a problem's line: its words, and where it goes. */
export type ProblemLink = { words: string; href: string };

/** The problems that give links, by code: each one's links from its values. */
const LINKS: Record<string, (values: ProblemValues) => ProblemLink[]> = {
  // Each contact by its ID, to its page in CiviCRM, where its number is fixed.
  "jobs.civicrmNumbersUnread": (values) =>
    numbers(values.contacts).map((id) => ({ words: String(id), href: civicrmContactHref(id) })),
};

/** The numbers in a value that holds a list of them; none in one that doesn't, such as a run's from before it was kept. */
function numbers(value: ProblemValue | undefined): number[] {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === "number") : [];
}

/** The links a problem's line gives: none for a problem that gives none. */
export function problemLinks(problem: Problem): ProblemLink[] {
  const links = problem.code === undefined ? undefined : LINKS[problem.code];
  return links ? links(problem.values ?? {}) : [];
}
