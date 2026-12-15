import { beforeEach, expect, it, vi } from "vitest";
import { JOBS, type ImportJob } from "@/lib/import-runs";

// Each job's own function, so this checks which one runJob() calls, with
// what, and not what the job does: each job's module tests that, and
// app/api/cron/routes.test.ts runs each through its route.
const ran = vi.hoisted(() => ({ calls: [] as unknown[][] }));
const job =
  (name: string) =>
  (...args: unknown[]) => {
    ran.calls.push([name, ...args]);
    return Promise.resolve(name);
  };

vi.mock("@/lib/server/import-runs.server", () => ({
  startRunning: () => Promise.resolve(true),
  stopRunning: () => Promise.resolve(),
}));
vi.mock("@/lib/events/luma-import.server", () => ({ importLuma: job("importLuma") }));
vi.mock("./civicrm-import.server", () => ({ importCivicrm: job("importCivicrm") }));
vi.mock("./gmail-reading.server", () => ({ readGmail: job("readGmail") }));
vi.mock("./sending.server", () => ({ runSending: job("runSending") }));
vi.mock("@/lib/politicians/imports.server", () => ({ importBodyCounts: job("importBodyCounts") }));
vi.mock("./controlai-import.server", () => ({ importControlAiLetter: job("importControlAiLetter") }));
vi.mock("./controlai-statement-import.server", () => ({ importControlAiStatement: job("importControlAiStatement") }));
vi.mock("./edm-import.server", () => ({ importEdm: job("importEdm") }));
vi.mock("@/lib/press/survey.server", () => ({ runPressSurvey: job("runPressSurvey") }));
vi.mock("./log-retention.server", () => ({ runTidying: job("runTidying") }));
vi.mock("./postal-codes-import.server", () => ({ importPostalCodes: job("importPostalCodes") }));

const { runJob } = await import("./jobs.server");

beforeEach(() => {
  ran.calls = [];
});

it("runs each job with its own function, as who started it, with the request where the job takes one", async () => {
  const request = new Request("https://pauseai.uk/api/cron/x");
  for (const name of Object.keys(JOBS) as ImportJob[]) await runJob(name, "jo@pauseai.uk", request);
  expect(ran.calls).toEqual([
    ["importLuma", "jo@pauseai.uk"],
    ["importCivicrm", "jo@pauseai.uk"],
    ["readGmail", "jo@pauseai.uk", request],
    ["runSending", "jo@pauseai.uk", request],
    ["importBodyCounts", "parliament", "jo@pauseai.uk"],
    ["importBodyCounts", "scottish-parliament", "jo@pauseai.uk"],
    ["importBodyCounts", "senedd", "jo@pauseai.uk"],
    ["importBodyCounts", "ni-assembly", "jo@pauseai.uk"],
    ["importControlAiLetter", "jo@pauseai.uk"],
    ["importControlAiStatement", "jo@pauseai.uk"],
    ["importEdm", "jo@pauseai.uk"],
    ["runPressSurvey", "jo@pauseai.uk", request],
    ["runTidying", "jo@pauseai.uk", request],
    ["importPostalCodes", "jo@pauseai.uk"],
  ]);
});
