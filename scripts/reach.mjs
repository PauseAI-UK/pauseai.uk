// Lists the files that reach the most storyboard flows: a change to one
// reruns every flow that reaches it (scripts/storyboard-reach.mjs), so the
// files at the top are where a narrower import saves the most review time.
// It reads the map the storyboard keeps of what each flow opened, from the
// kept tree with the most flows that recorded it, in the main checkout's
// test-results/storyboard-frames/ (scripts/storyboard-store.mjs), and counts
// the desktop flows only, as a change reruns a phone flow with its desktop
// one. Run it after a storyboard review: with no kept flows, it says so.
//
//   npm run reach              the thirty files that reach the most flows
//   npm run reach -- 100       the hundred
//   npm run reach -- lib/email the files under lib/email/, most first
//   npm run reach -- --branch  the files this branch changes from origin/main,
//                              committed or not, those that reach most first:
//                              which of them make a review picture the flows it does
//   npm run reach -- --doors <file>
//                              the pages, routes and other ways in (flowDoors)
//                              by which flows reach the file, each with how many
//   npm run reach -- --doors <file> <door> …
//                              and how many reach it only through those doors
//   npm run reach -- --path <from> <to>
//                              the shortest chain of imports from one file to the other
//   npm run reach -- --without <file> <from>:<to> …
//                              how many flows reach the file now, and how many would
//                              with those imports gone: what a split would save
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { closure, flowDoors, flowReach, reachContext } from "./storyboard-reach.mjs";
import { keptTrees, readTree, storeDir } from "./storyboard-store.mjs";
import { changedFiles } from "./test-changed.mjs";

/** Whether a file is the site's code, which a flow can reach: not a test, the storyboard's own code or a script. */
export function isSiteCode(path) {
  return !/^(tests|scripts)\//.test(path) && !/\.(test|spec)\.[cm]?[jt]sx?$/.test(path);
}

/** The desktop flows of the kept tree with the most flows that recorded what they opened, each with its key. */
export function newestRuns(store) {
  let best = [];
  for (const tree of keptTrees(store)) {
    const runs = readTree(store, tree)
      .frames.filter((run) => run.opened && (run.viewport ?? "desktop") === "desktop")
      .map((run) => ({ ...run, key: `${run.viewport ?? "desktop"}|${run.section}|${run.flow}` }));
    if (runs.length > best.length) best = runs;
  }
  return best;
}

/**
 * The files `runs` reach that `keep` keeps, the site's own if not told,
 * each with how many of them reach it, most first, then by path.
 */
export function mostReaching(runs, context, keep = isSiteCode) {
  const counts = new Map();
  for (const run of runs)
    for (const path of flowReach(run, context)) if (keep(path)) counts.set(path, (counts.get(path) ?? 0) + 1);
  return [...counts]
    .map(([path, flows]) => ({ path, flows }))
    .sort((a, b) => b.flows - a.flows || a.path.localeCompare(b.path));
}

/** The lines to print: each file's count of flows, of how many there are, and its path. */
export function reachLines(found, total, limit) {
  const width = String(total).length;
  return found.slice(0, limit).map(({ path, flows }) => `${String(flows).padStart(width)}/${total}  ${path}`);
}

/**
 * Which doors (flowDoors) lead `runs` to `file`: for the flows that reach
 * it, each door whose imports lead there, with how many of those flows came
 * in by it, most first, then by name; and how many of them reach it only
 * through the doors `named`, which narrowing those doors' imports would
 * stop reaching it. A gallery group's flow reaches less than its doors'
 * imports (flowReach), so a door is counted only for a flow that reaches
 * the file.
 */
export function doorsTo(runs, context, file, named = []) {
  const leads = new Map();
  const leadsThere = ({ entries }) => {
    const key = entries.join("|");
    if (!leads.has(key)) leads.set(key, closure(context.graph, entries).has(file));
    return leads.get(key);
  };
  const counts = new Map();
  let flows = 0;
  let onlyNamed = 0;
  for (const run of runs) {
    if (!flowReach(run, context).has(file)) continue;
    flows++;
    const doors = [
      ...new Set(
        flowDoors(run, context)
          .filter((door) => (door.public ? door.door === file : leadsThere(door)))
          .map((door) => door.door),
      ),
    ];
    for (const door of doors) counts.set(door, (counts.get(door) ?? 0) + 1);
    if (doors.every((door) => named.includes(door))) onlyNamed++;
  }
  const doors = [...counts]
    .map(([door, count]) => ({ door, flows: count }))
    .sort((a, b) => b.flows - a.flows || a.door.localeCompare(b.door));
  return { flows, doors, onlyNamed };
}

/** The lines to print for doorsTo's answer, of `total` flows. */
export function doorLines(file, { flows, doors, onlyNamed }, total, named = []) {
  if (flows === 0) return [`No flow reaches ${file}.`];
  const width = String(flows).length;
  return [
    `${flows}/${total} flows reach ${file}, through:`,
    ...doors.map(({ door, flows: count }) => `${String(count).padStart(width)}  ${door}`),
    ...(named.length ? [`${onlyNamed} of them reach it only through ${named.join(", ")}.`] : []),
  ];
}

/** The shortest chain of imports from `from` to `to` in `graph`, both ends included, or undefined if there's none. */
export function importPath(graph, from, to) {
  const before = new Map([[from, undefined]]);
  const queue = [from];
  while (queue.length > 0) {
    const path = queue.shift();
    if (path === to) {
      const chain = [];
      for (let at = to; at !== undefined; at = before.get(at)) chain.unshift(at);
      return chain;
    }
    for (const next of graph.get(path) ?? [])
      if (!before.has(next)) {
        before.set(next, path);
        queue.push(next);
      }
  }
  return undefined;
}

/** The lines to print for importPath's answer: a file a line, each importing the next. */
export function pathLines(from, to, chain) {
  if (!chain) return [`${from} doesn't import ${to}, directly or through other files.`];
  return chain.map((path, at) => `${"  ".repeat(at)}${path}`);
}

/**
 * The imports `cuts` names, each `<from>:<to>`, as pairs; undefined if one
 * isn't a pair of paths.
 */
export function parseCuts(cuts) {
  const pairs = cuts.map((cut) => cut.split(":"));
  if (pairs.length === 0 || pairs.some((pair) => pair.length !== 2 || !pair[0] || !pair[1])) return undefined;
  return pairs.map(([from, to]) => ({ from, to }));
}

/**
 * How many of `runs` reach `file` with the map as it is, and with each
 * import of `cuts` gone: what splitting those imports off would save,
 * before doing it. The rest of the map stays, so a flow that reaches the
 * file another way still counts.
 */
export function reachWithout(runs, context, file, cuts) {
  const graph = new Map(context.graph);
  for (const { from, to } of cuts)
    graph.set(
      from,
      (graph.get(from) ?? []).filter((path) => path !== to),
    );
  const without = { ...context, graph, reaches: new Map() };
  const count = (map) => runs.filter((run) => flowReach(run, map).has(file)).length;
  return { now: count(context), without: count(without) };
}

/** The lines to print for reachWithout's answer, of `total` flows. */
export function withoutLines(file, { now, without }, total, cuts) {
  return [
    `${now}/${total} flows reach ${file}, and ${without} would without:`,
    ...cuts.map(({ from, to }) => `  ${from} importing ${to}`),
  ];
}

/** Which files to list, for the command line's argument: the branch's, those under a folder, or the site's. */
export function keepFor(arg, branch) {
  if (arg === "--branch") return (path) => branch().includes(path);
  const under = /^\d+$/.test(arg) ? "" : arg;
  return (path) => isSiteCode(path) && path.startsWith(under);
}

function main() {
  const [arg = "", ...rest] = process.argv.slice(2);
  if (arg === "--path") {
    const [from, to] = rest;
    if (!from || !to) {
      console.error("Say which files: npm run reach -- --path <from> <to>");
      process.exit(1);
    }
    console.log(pathLines(from, to, importPath(reachContext(process.cwd()).graph, from, to)).join("\n"));
    return;
  }
  const limit = /^\d+$/.test(arg) ? Number(arg) : arg ? Infinity : 30;
  let branch;
  const keep = keepFor(arg, () => (branch ??= changedFiles()));
  const common = execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" });
  const runs = newestRuns(storeDir(dirname(common.trim())));
  if (runs.length === 0) {
    console.error("No kept flows say what they opened: run npm run storyboard first.");
    process.exit(1);
  }
  const context = reachContext(process.cwd());
  if (arg === "--doors") {
    const [file, ...named] = rest;
    if (!file) {
      console.error("Say which file: npm run reach -- --doors <file> [door …]");
      process.exit(1);
    }
    console.log(doorLines(file, doorsTo(runs, context, file, named), runs.length, named).join("\n"));
    return;
  }
  if (arg === "--without") {
    const [file, ...given] = rest;
    const cuts = parseCuts(given);
    if (!file || !cuts) {
      console.error("Say which file, and the imports to leave out: npm run reach -- --without <file> <from>:<to> …");
      process.exit(1);
    }
    console.log(withoutLines(file, reachWithout(runs, context, file, cuts), runs.length, cuts).join("\n"));
    return;
  }
  console.log(reachLines(mostReaching(runs, context, keep), runs.length, limit).join("\n"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
