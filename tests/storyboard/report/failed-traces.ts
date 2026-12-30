import { copyFileSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { basename, join, relative } from "node:path";
import type { Reporter, TestCase, TestResult, TestStep } from "@playwright/test/reporter";

// Keeps the trace of each flow that fails where the next run leaves it.
// Playwright empties its own output folder before every run, so the trace of
// a flow that fails now and then would go as soon as it was run again to see
// whether it does. And says which of the flow's steps took longest, as what
// a flow that ran out of time was waiting for is seldom the step it failed on.

/** Where the traces are kept, in the checkout's test-results. */
export const TRACES = join("test-results", "storyboard-traces");

/** How many are kept, the newest: some hundreds of kilobytes each. */
export const MOST_TRACES = 40;

/** How many of a failed flow's steps are named. */
const STEPS_NAMED = 3;

/** The steps that hold no others, which are where the time goes. */
function leaves(steps: TestStep[]): TestStep[] {
  return steps.flatMap((step) => (step.steps.length > 0 ? leaves(step.steps) : [step]));
}

/** The longest of `steps`, longest first, each with its time and its line. */
export function longestSteps(steps: TestStep[]): string[] {
  return leaves(steps)
    .sort((a, b) => b.duration - a.duration)
    .slice(0, STEPS_NAMED)
    .map(({ title, duration, location }) => {
      const at = location ? ` (${relative(process.cwd(), location.file)}:${location.line})` : "";
      return `${(duration / 1000).toFixed(1)}s ${title}${at}`;
    });
}

export default class FailedTraces implements Reporter {
  private readonly dir: string;
  private readonly print: (message: string) => void;

  // Playwright gives a reporter its options, none here, as its first argument.
  constructor(_options?: unknown, dir = TRACES, print: (message: string) => void = console.log) {
    this.dir = dir;
    this.print = print;
  }

  onTestEnd(test: TestCase, result: TestResult) {
    if (result.status === "passed" || result.status === "skipped") return;
    const lines = [`Storyboard: "${test.title}" failed. Its longest steps:`];
    lines.push(...longestSteps(result.steps).map((step) => `  ${step}`));
    const trace = result.attachments.find((attachment) => attachment.name === "trace")?.path;
    if (trace) lines.push(`  Its trace: npx playwright show-trace ${this.keep(trace, test, result)}`);
    this.print(lines.join("\n"));
  }

  /** Copies `trace` to the folder, letting the oldest there go, and returns where it is. */
  private keep(trace: string, test: TestCase, result: TestResult): string {
    const section = basename(test.location.file).replace(/\.spec\.ts$/, "");
    const flow = [test.parent.project()?.name, section, test.title].join(" ");
    const slug = flow.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    // Named by when the flow began first, so the names sort by age.
    const name = `${result.startTime.toISOString().replace(/[:.]/g, "-")}-${slug.slice(0, 100)}.zip`;
    mkdirSync(this.dir, { recursive: true });
    copyFileSync(trace, join(this.dir, name));
    for (const old of readdirSync(this.dir).sort().slice(0, -MOST_TRACES)) rmSync(join(this.dir, old));
    return join(this.dir, name);
  }
}
