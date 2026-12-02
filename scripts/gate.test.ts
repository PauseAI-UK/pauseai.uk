import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  busyReason,
  changedFiles,
  fastPlan,
  formatDuration,
  formatTable,
  groupState,
  keptStates,
  limitNote,
  onlyGroups,
  parseArgs,
  passed,
  runningGate,
  runPlan,
  runStep,
  slowPlan,
  staleTypesHint,
  statusWriter,
  tail,
  withEnv,
} from "./gate.mjs";

/** A step that runs a line of JavaScript in Node. */
const node = (id: string, code: string, extra: { minutes?: number; required?: boolean } = {}) => ({
  id,
  label: id,
  command: "node",
  args: ["-e", code],
  minutes: extra.minutes ?? 1,
  required: extra.required,
});

describe("parseArgs", () => {
  it("runs everything by default, the fast checks alone with --fast, and leaves out the storyboard with --no-storyboard", () => {
    expect(parseArgs([])).toEqual({ fast: false, storyboard: true });
    expect(parseArgs(["--fast"])).toEqual({ fast: true, storyboard: true });
    expect(parseArgs(["--no-storyboard"])).toEqual({ fast: false, storyboard: false });
  });

  it("runs only the groups --only names", () => {
    expect(parseArgs(["--only", "test,checks"])).toEqual({ fast: false, storyboard: true, only: ["test", "checks"] });
  });

  it("refuses --only with options that leave none of its groups to run", () => {
    expect(() => parseArgs(["--only", "test,flows", "--fast"])).toThrow("Nothing to run");
    expect(() => parseArgs(["--no-storyboard", "--only", "flows"])).toThrow("Nothing to run");
    expect(parseArgs(["--fast", "--only", "checks,test"]).only).toEqual(["checks", "test"]);
    expect(parseArgs(["--no-storyboard", "--only", "flows,test"]).only).toEqual(["flows", "test"]);
  });

  it("refuses a group it doesn't know, or none", () => {
    expect(() => parseArgs(["--only", "test,lint"])).toThrow('--only takes checks, test, flows, not "lint"');
    expect(() => parseArgs(["--only"])).toThrow('not ""');
  });

  it("refuses anything else", () => {
    expect(() => parseArgs(["--slow"])).toThrow("Unknown option --slow");
  });
});

describe("onlyGroups", () => {
  it("keeps only the steps in the groups named, dropping the lanes and phases left empty", () => {
    const plan = [...fastPlan(["lib/a.ts"]), ...slowPlan({ storyboard: true })];
    const ids = (phases: ReturnType<typeof onlyGroups>) =>
      phases.map((lanes) => lanes.map((lane) => lane.map((step) => step.id)));
    expect(ids(onlyGroups(plan, ["test"]))).toEqual([[["test", "query-costs"]]]);
    expect(ids(onlyGroups(plan, ["flows"]))).toEqual([[["storyboard"]]]);
    expect(ids(onlyGroups(plan, ["checks"]))).toEqual([
      [["prettier"]],
      [["tsc"], ["eslint"], ["stylelint"], ["migration-order"], ["packages"]],
      [
        ["typecheck"],
        ["lint", "lint-css", "lint-unused", "format-check", "placeholders"],
        ["backup-install", "backup-test", "backup-typecheck"],
      ],
    ]);
  });
});

describe("keptStates", () => {
  const file = (status: object | string) => {
    const path = join(mkdtempSync(join(tmpdir(), "gate-")), "status.json");
    writeFileSync(path, typeof status === "string" ? status : JSON.stringify(status));
    return path;
  };
  const steps = { lint: "passed", test: "failed" };

  it("gives how each step stood in the last gate, if it ended on this commit", () => {
    expect(keptStates("abc123", file({ commit: "abc123", ended: true, steps }))).toEqual(steps);
  });

  it("gives nothing for another commit, a gate that never ended, or no file to read", () => {
    expect(keptStates("abc123", file({ commit: "def456", ended: true, steps }))).toEqual({});
    expect(keptStates("abc123", file({ commit: "abc123", ended: false, steps }))).toEqual({});
    expect(keptStates("abc123", file("{"))).toEqual({});
    expect(keptStates("abc123", join(tmpdir(), "no-such-gate", "status.json"))).toEqual({});
  });
});

describe("changedFiles", () => {
  it("lists each changed file once, sorted, leaving out the deleted", () => {
    const exists = (file: string) => file !== "gone.ts";
    expect(changedFiles(["lib/b.ts\ngone.ts\nlib/a.ts\n", "lib/a.ts\nnew.css\n"], exists)).toEqual([
      "lib/a.ts",
      "lib/b.ts",
      "new.css",
    ]);
  });
});

describe("fastPlan", () => {
  it("formats every changed file first, then checks the types, the scripts with ESLint and the CSS with Stylelint at once", () => {
    const [[[prettier]], lanes] = fastPlan(["README.md", "lib/a.ts", "scripts/b.mjs", "styles/c.css"]);
    expect(prettier.args).toEqual([
      "prettier",
      "--write",
      "--ignore-unknown",
      "README.md",
      "lib/a.ts",
      "scripts/b.mjs",
      "styles/c.css",
    ]);
    expect(lanes.map(([step]) => [step.id, step.args, step.skip])).toEqual([
      ["tsc", ["run", "typecheck"], undefined],
      ["eslint", ["eslint", "--max-warnings", "0", "--no-warn-ignored", "lib/a.ts", "scripts/b.mjs"], undefined],
      ["stylelint", ["stylelint", "--allow-empty-input", "styles/c.css"], undefined],
      ["migration-order", ["scripts/migration-order.mjs", "--open-prs"], undefined],
      ["packages", ["scripts/packages-installed.mjs"], undefined],
    ]);
  });

  it("skips the checks that have no files to look at, but not the types, the migrations' order or the packages", () => {
    const [[[prettier]], lanes] = fastPlan([]);
    expect(prettier.skip).toBe("no changed files");
    expect(lanes.map(([step]) => step.skip)).toEqual([
      undefined,
      "no changed scripts",
      "no changed CSS",
      undefined,
      undefined,
    ]);
  });
});

describe("slowPlan", () => {
  it("runs CI's jobs as lanes at once: the types then the storyboard, the tests then their query costs, the linters, and the backup Worker", () => {
    const [lanes] = slowPlan({ storyboard: true });
    expect(lanes.map((lane) => lane.map((step) => step.label))).toEqual([
      ["npm run typecheck", "npm run storyboard -- --no-open"],
      ["npm test", "npm run query-costs"],
      ["npm run lint", "npm run lint:css", "npm run lint:unused", "npm run format:check", "npm run placeholders"],
      ["(backup) npm ci --no-audit --no-fund", "(backup) npm test", "(backup) npm run typecheck"],
    ]);
    expect(lanes[3].map((step) => step.cwd)).toEqual(["backup", "backup", "backup"]);
  });

  it("runs the determinism check after the storyboard when a file that decides how frames are pictured changed", () => {
    const [[types]] = slowPlan({ storyboard: true }, ["lib/a.ts", "tests/storyboard/frame.ts"]);
    expect(types.map((step) => step.label)).toEqual([
      "npm run typecheck",
      "npm run storyboard -- --no-open",
      "npm run storyboard:determinism",
    ]);
    const [[others]] = slowPlan({ storyboard: true }, ["lib/a.ts"]);
    expect(others.map((step) => step.id)).toEqual(["typecheck", "storyboard"]);
    const [[without]] = slowPlan({ storyboard: false }, ["playwright.config.ts"]);
    expect(without.map((step) => step.id)).toEqual(["typecheck"]);
  });

  it("leaves out the storyboard when asked", () => {
    const [[types]] = slowPlan({ storyboard: false });
    expect(types.map((step) => step.id)).toEqual(["typecheck"]);
    expect(slowPlan({ storyboard: false, busy: true })).toHaveLength(1);
  });

  it("on a busy machine, runs the storyboard after the rest, still needing the types", () => {
    const [first, after] = slowPlan({ storyboard: true, busy: true }, ["tests/storyboard/frame.ts"]);
    expect(first[0].map((step) => step.id)).toEqual(["typecheck"]);
    expect(after).toEqual([[expect.objectContaining({ id: "storyboard", needs: "typecheck" }), expect.anything()]]);
    expect(after[0][1]).toMatchObject({ id: "determinism", needs: "typecheck" });
  });

  it("marks the backup tests alone to run on the gate's own Postgres, as the rest use the checkout's", () => {
    const steps = slowPlan({ storyboard: true }, ["tests/storyboard/frame.ts"]).flat(2);
    expect(steps.filter((step) => step.postgres).map((step) => step.id)).toEqual(["backup-test"]);
  });
});

describe("withEnv", () => {
  it("adds the variables to the steps marked postgres alone", () => {
    const env = { PGHOST: "/dev/shm/gate-postgres-1" };
    const steps = withEnv(slowPlan({ storyboard: true }), env).flat(2);
    expect(steps.filter((step) => step.env).map((step) => step.id)).toEqual(["backup-test"]);
    expect(steps.find((step) => step.id === "backup-test")?.env).toBe(env);
  });
});

describe("formatDuration", () => {
  it("gives seconds under a minute, and minutes and seconds over", () => {
    expect(formatDuration(4_400)).toBe("4s");
    expect(formatDuration(65_000)).toBe("1m05s");
  });
});

describe("formatTable", () => {
  it("lines up each command's exit code, time and log, with a dash for one that didn't run", () => {
    const step = (label: string) => ({ id: label, label, command: "npm", args: [], minutes: 1 });
    expect(
      formatTable([
        { step: step("npm test"), code: 1, ms: 65_000, log: "tmp/gate/test.log" },
        { step: step("npx stylelint"), code: null, ms: 0, note: "no changed CSS" },
      ]),
    ).toBe(
      [
        "Command        Exit  Time   Log",
        "npm test       1     1m05s  tmp/gate/test.log",
        "npx stylelint  -     -      no changed CSS",
      ].join("\n"),
    );
  });
});

describe("staleTypesHint", () => {
  it("says the generated types are stale when every error is in them", () => {
    const log = [
      ".next/types/validator.ts(12,3): error TS2307: Cannot find module '../../app/old/route.js'.",
      ".next-serve/dev/types/validator.ts(4,1): error TS2307: Cannot find module '../../../app/old/page.js'.",
      ".next/types/validator.ts(13,3): error TS2307: Cannot find module '../../app/older/route.js'.",
    ].join("\n");
    expect(staleTypesHint(log)).toBe(
      "Every error is in types a build or `next dev` left (.next/types, .next-serve/dev/types), for code since changed. Remove those folders and run the gate again.",
    );
    expect(staleTypesHint(log.split("\n")[0])).toContain("(.next/types), for code since changed. Remove that folder");
  });

  it("says nothing when an error is in the branch's own code, or there's none", () => {
    const log = [
      ".next/types/validator.ts(12,3): error TS2307: Cannot find module.",
      "lib/a.ts(1,7): error TS2322: Type 'string' is not assignable to type 'number'.",
    ].join("\n");
    expect(staleTypesHint(log)).toBeUndefined();
    expect(staleTypesHint("Generating route types...")).toBeUndefined();
  });
});

describe("runningGate", () => {
  const file = (status: object | string) => {
    const path = join(mkdtempSync(join(tmpdir(), "gate-")), "status.json");
    writeFileSync(path, typeof status === "string" ? status : JSON.stringify(status));
    return path;
  };
  const alive = (pid: number) => pid === 4242;

  it("names another gate that hasn't ended and is still running", () => {
    expect(runningGate(file({ pid: 4242, ended: false }), alive)).toBe(4242);
  });

  it("names none that ended, was killed, is this one, or left no file", () => {
    expect(runningGate(file({ pid: 4242, ended: true }), alive)).toBeUndefined();
    expect(runningGate(file({ pid: 999, ended: false }), alive)).toBeUndefined();
    expect(runningGate(file({ pid: process.pid, ended: false }), () => true)).toBeUndefined();
    expect(runningGate(file("{"), alive)).toBeUndefined();
  });

  it("asks the system whether the process is there by default", () => {
    expect(runningGate(file({ pid: process.ppid, ended: false }))).toBe(process.ppid);
    expect(runningGate(file({ pid: 2 ** 22 + 1, ended: false }))).toBeUndefined();
  });
});

describe("tail", () => {
  it("gives a file's last lines", () => {
    const file = join(mkdtempSync(join(tmpdir(), "gate-")), "a.log");
    writeFileSync(file, "one\ntwo\nthree\n");
    expect(tail(file, 2)).toBe("two\nthree");
  });
});

describe("groupState", () => {
  it("is failed if one has, running while any is or some wait their turn, passed once all have, and waiting before any starts", () => {
    expect(groupState(["waiting", "waiting"])).toBe("waiting");
    expect(groupState(["running", "waiting"])).toBe("running");
    // Between two commands of a lane: one done, the next not started.
    expect(groupState(["passed", "waiting"])).toBe("running");
    expect(groupState(["passed", "skipped"])).toBe("passed");
    expect(groupState(["passed", "failed", "running"])).toBe("failed");
    expect(groupState(["failed", "skipped"])).toBe("failed");
  });
});

describe("statusWriter", () => {
  const steps = ["prettier", "typecheck", "storyboard", "test", "lint"].map((id) => node(id, ""));

  it("keeps a file of how each command stands, and each group: the quick checks together, the tests and the flows apart", () => {
    const dir = mkdtempSync(join(tmpdir(), "gate-"));
    const file = join(dir, "status.json");
    const said = () => JSON.parse(readFileSync(file, "utf8"));
    const status = statusWriter(steps, "abc123", file);
    expect(said()).toMatchObject({
      pid: process.pid,
      commit: "abc123",
      ended: false,
      groups: { checks: "waiting", flows: "waiting", test: "waiting" },
      steps: { prettier: "waiting", typecheck: "waiting", storyboard: "waiting", test: "waiting", lint: "waiting" },
    });
    expect(new Date(said().startedAt).getTime()).toBeLessThanOrEqual(new Date(said().updatedAt).getTime());
    status.set(steps[0], "passed");
    status.set(steps[3], "running");
    expect(said()).toMatchObject({
      groups: { checks: "running", flows: "waiting", test: "running" },
      steps: { prettier: "passed", test: "running" },
    });
    status.set(steps[1], "passed");
    status.set(steps[4], "passed");
    status.set(steps[3], "failed");
    status.set(steps[2], "running");
    expect(said().groups).toEqual({ checks: "passed", flows: "running", test: "failed" });
    status.set(steps[2], "passed");
    status.end();
    expect(said()).toMatchObject({ ended: true, groups: { checks: "passed", flows: "passed", test: "failed" } });
    // Each write is moved into place, and leaves nothing beside the file.
    expect(readdirSync(dir)).toEqual(["status.json"]);
  });

  it("has only the groups the gate is running", () => {
    const file = join(mkdtempSync(join(tmpdir(), "gate-")), "status.json");
    statusWriter(steps.slice(0, 2), "abc123", file);
    expect(JSON.parse(readFileSync(file, "utf8")).groups).toEqual({ checks: "waiting" });
  });

  it("keeps how the steps it isn't running stood, in their groups, and runs its own afresh", () => {
    const file = join(mkdtempSync(join(tmpdir(), "gate-")), "status.json");
    const status = statusWriter([steps[3]], "abc123", file, { lint: "passed", storyboard: "failed", test: "failed" });
    const said = () => JSON.parse(readFileSync(file, "utf8"));
    expect(said()).toMatchObject({
      groups: { checks: "passed", flows: "failed", test: "waiting" },
      steps: { lint: "passed", storyboard: "failed", test: "waiting" },
    });
    status.set(steps[3], "passed");
    expect(said().groups.test).toBe("passed");
  });
});

describe("runStep", () => {
  const logDir = () => mkdtempSync(join(tmpdir(), "gate-"));

  it("says when a command starts running, and whether it passed, failed or was skipped", async () => {
    const states: string[] = [];
    const changed = (step: { id: string }, state: string) => states.push(`${step.id} ${state}`);
    await runStep(node("ok", ""), logDir(), undefined, changed);
    await runStep(node("fails", "process.exit(3)"), logDir(), undefined, changed);
    await runStep({ ...node("stylelint", ""), skip: "no changed CSS" }, logDir(), undefined, changed);
    expect(states).toEqual(["ok running", "ok passed", "fails running", "fails failed", "stylelint skipped"]);
  });

  it("runs a command with its output in its log, and reports it starting and finishing", async () => {
    const dir = logDir();
    const lines: string[] = [];
    const result = await runStep(node("hello", "console.log('hi'); console.error('oh')"), dir, (line) =>
      lines.push(line),
    );
    expect(result.code).toBe(0);
    expect(readFileSync(join(dir, "hello.log"), "utf8")).toBe("hi\noh\n");
    expect(lines[0]).toMatch(/^▶ hello \(.*hello\.log, limit 1m\)$/);
    expect(lines[1]).toMatch(/^✓ hello: 0, \d+s$/);
  });

  it("gives a failed command's exit code", async () => {
    const lines: string[] = [];
    const result = await runStep(node("fails", "process.exit(3)"), logDir(), (line) => lines.push(line));
    expect(result.code).toBe(3);
    expect(lines[1]).toMatch(/^✗ fails: 3/);
  });

  it("stops a command at its limit, exiting 124 as timeout does", async () => {
    const result = await runStep(node("hangs", "setInterval(() => {}, 1000)", { minutes: 0.005 }), logDir());
    expect(result.code).toBe(124);
    expect(result.note).toMatch(/^stopped at its limit of 0.005m/);
  });

  it("says a command stopped at its limit may have been slowed by the load, when the load is over the cores", () => {
    expect(limitNote(5, 3, 14)).toBe("stopped at its limit of 5m");
    expect(limitNote(5, 97.6, 14)).toBe(
      "stopped at its limit of 5m with the load at 98 on 14 cores, so perhaps from that",
    );
  });

  it("holds the storyboard back on a machine with few cores, or one already busy", () => {
    expect(busyReason(3, 32)).toBeUndefined();
    expect(busyReason(16.6, 32)).toBe("the load is already 17 on 32 cores");
    expect(busyReason(0, 14)).toBe("only 14 cores");
    expect(typeof busyReason()).not.toBe("number");
  });

  it("gives 128 and the signal's number for a command a signal stopped", async () => {
    const result = await runStep(node("killed", "process.kill(process.pid, 'SIGKILL')"), logDir());
    expect(result.code).toBe(128 + 9);
  });

  it("gives 127 for a command that isn't there", async () => {
    const step = { id: "missing", label: "missing", command: "no-such-command-anywhere", args: [], minutes: 1 };
    const result = await runStep(step, logDir());
    expect(result.code).toBe(127);
    expect(result.note).toContain("ENOENT");
  });

  it("runs a command with its step's variables added to the gate's", async () => {
    const dir = logDir();
    const step = { ...node("env", "console.log(process.env.PGHOST, typeof process.env.PATH)"), env: { PGHOST: "/x" } };
    expect((await runStep(step, dir)).code).toBe(0);
    expect(readFileSync(join(dir, "env.log"), "utf8")).toBe("/x string\n");
  });

  it("doesn't run a skipped step", async () => {
    const step = { ...node("skipped", "process.exit(1)"), skip: "no changed CSS" };
    expect(await runStep(step, logDir())).toMatchObject({ code: null, note: "no changed CSS" });
  });
});

describe("runPlan", () => {
  it("runs each lane's steps in order, the lanes at once, and stops a lane at a failed required step", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gate-"));
    const results = await runPlan(
      [
        [
          [node("types", "process.exit(2)", { required: true }), node("storyboard", "")],
          [node("lint", "process.exit(1)"), node("format", "")],
        ],
        [[node("after", "")]],
      ],
      dir,
    );
    expect(results.map(({ step, code, note }) => [step.id, code, note])).toEqual([
      ["types", 2, undefined],
      ["storyboard", null, "skipped: types failed"],
      ["lint", 1, undefined],
      ["format", 0, undefined],
      ["after", 0, undefined],
    ]);
    expect(passed(results)).toBe(false);
    expect(passed(results.slice(3))).toBe(true);
  });

  it("skips a step whose needs failed in an earlier phase, and runs one whose needs isn't in the plan", async () => {
    const results = await runPlan(
      [
        [[node("types", "process.exit(2)")], [node("test", "")]],
        [
          [
            { ...node("storyboard", ""), needs: "types" },
            { ...node("alone", ""), needs: "left-out" },
          ],
        ],
      ],
      mkdtempSync(join(tmpdir(), "gate-")),
    );
    expect(results.map(({ step, code, note }) => [step.id, code, note])).toEqual([
      ["types", 2, undefined],
      ["test", 0, undefined],
      ["storyboard", null, "skipped: types failed"],
      ["alone", 0, undefined],
    ]);
  });

  it("says how each step stands as it goes, one left out after a failed required step as skipped", async () => {
    const states: string[] = [];
    await runPlan(
      [[[node("types", "process.exit(2)", { required: true }), node("storyboard", "")]]],
      mkdtempSync(join(tmpdir(), "gate-")),
      undefined,
      (step, state) => states.push(`${step.id} ${state}`),
    );
    expect(states).toEqual(["types running", "types failed", "storyboard skipped"]);
  });
});
