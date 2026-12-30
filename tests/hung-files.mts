// Stops a Vitest run when no test of a file has finished within a limit,
// naming the file. The limit is on the time since its last test finished, not
// on the whole file, as a file of a hundred tests can take many minutes on a
// loaded machine with nothing wrong. A test's own time limit runs inside the
// page or worker the test runs in, so it never fires once that's stuck: a
// component whose effect sets state on every render freezes a browser test's
// page, and the run then prints nothing more and never ends. This runs in
// Vitest's own process, as a reporter (vitest.config.mts), so it still can.
import type { Reporter, TestCase, TestModule, Vitest } from "vitest/node";

/**
 * How long a file may go with no test finishing. Longer than a test's own
 * limit (TEST_LIMIT_MS, tests/limits.mts), so only a file that's stuck where
 * that can't fire gets here.
 */
export const QUIET_LIMIT_MS = 5 * 60_000;

/** How long Vitest gets to close down before the process is ended under it. */
const CLOSE_LIMIT_MS = 10_000;

/** What the run prints for a file that's stuck. */
export function hungMessage(project: string, file: string, limitMs: number): string {
  const minutes = limitMs / 60_000;
  return [
    "",
    `✗ ${file} (${project}) has had no test finish for ${minutes === 1 ? "a minute" : `${minutes} minutes`}, so the run is stopped.`,
    "  It's stuck where its tests' own time limit can't fire, such as a component that renders in an endless loop",
    "  (an effect that sets state each time it runs). Run the file on its own to find the test.",
    "",
  ].join("\n");
}

/** Ends the run as failed: Vitest is asked to cancel and close, and the process exits whether or not it manages to. */
async function endRun(vitest: Vitest): Promise<never> {
  const closed = vitest.cancelCurrentRun("test-failure").then(() => vitest.close());
  const gaveUp = new Promise((resolve) => setTimeout(resolve, CLOSE_LIMIT_MS).unref());
  await Promise.race([closed, gaveUp]).catch(() => {});
  process.exit(1);
}

export class HungFiles implements Reporter {
  private vitest: Vitest | undefined;
  private readonly running = new Map<TestModule, ReturnType<typeof setTimeout>>();
  private readonly limitMs: number;
  private readonly stop: (vitest: Vitest) => unknown;
  private readonly print: (message: string) => void;

  constructor(
    limitMs = QUIET_LIMIT_MS,
    stop: (vitest: Vitest) => unknown = endRun,
    print: (message: string) => void = (message) => process.stderr.write(`${message}\n`),
  ) {
    this.limitMs = limitMs;
    this.stop = stop;
    this.print = print;
  }

  onInit(vitest: Vitest): void {
    this.vitest = vitest;
  }

  onTestModuleStart(module: TestModule): void {
    this.watch(module);
  }

  /** A test finished, so its file isn't stuck: its time starts again. */
  onTestCaseResult(test: TestCase): void {
    if (this.running.has(test.module)) this.watch(test.module);
  }

  private watch(module: TestModule): void {
    clearTimeout(this.running.get(module));
    const timer = setTimeout(() => {
      this.print(hungMessage(module.project.name, module.relativeModuleId, this.limitMs));
      this.clear();
      this.stop(this.vitest!);
    }, this.limitMs);
    // The timer alone doesn't keep the process going once the run is over.
    timer.unref();
    this.running.set(module, timer);
  }

  onTestModuleEnd(module: TestModule): void {
    clearTimeout(this.running.get(module));
    this.running.delete(module);
  }

  onTestRunEnd(): void {
    this.clear();
  }

  private clear(): void {
    for (const timer of this.running.values()) clearTimeout(timer);
    this.running.clear();
  }
}
