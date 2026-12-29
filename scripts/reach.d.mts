import type { Context } from "./storyboard-reach.mjs";

type Run = { key: string; section: string; flow: string; viewport?: string; opened?: string[] };

export function isSiteCode(path: string): boolean;
export function newestRuns(store: string): Run[];
export function mostReaching(
  runs: Run[],
  context: Context,
  keep?: (path: string) => boolean,
): { path: string; flows: number }[];
export function keepFor(arg: string, branch: () => string[]): (path: string) => boolean;
export function reachLines(found: { path: string; flows: number }[], total: number, limit: number): string[];
type Doors = { flows: number; doors: { door: string; flows: number }[]; onlyNamed: number };
export function doorsTo(runs: Run[], context: Context, file: string, named?: string[]): Doors;
export function doorLines(file: string, doors: Doors, total: number, named?: string[]): string[];
export function importPath(graph: Map<string, string[]>, from: string, to: string): string[] | undefined;
export function pathLines(from: string, to: string, chain: string[] | undefined): string[];
type Cut = { from: string; to: string };
export function parseCuts(cuts: string[]): Cut[] | undefined;
export function reachWithout(
  runs: Run[],
  context: Context,
  file: string,
  cuts: Cut[],
): { now: number; without: number };
export function withoutLines(
  file: string,
  counts: { now: number; without: number },
  total: number,
  cuts: Cut[],
): string[];
