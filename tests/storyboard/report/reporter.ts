import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join, relative } from "node:path";
import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { RECORDING } from "../../../scripts/storyboard-reach.mjs";
import { carryRuns, type FlowRun, type PlaceholderText, type RunManifest } from "./frames.ts";

// Collects the frames (tests/storyboard/frame.ts) of every flow into
// STORYBOARD_DIR/<side>/: their pictures, and `frames.json`, which
// board.ts pairs with the other side's. scripts/storyboard.mjs sets
// STORYBOARD_DIR (the run's folder), STORYBOARD_SIDE ("branch", or
// "main-run") and STORYBOARD_RUN_AT, and STORYBOARD_TREE and STORYBOARD_SETUP
// when the build is known to be of that tree, on those installed
// dependencies; CI's run sets none, and this reporter then does nothing.
//
// A partial run's branch folder starts as hard links to the last run's, so
// the flows it doesn't run are carried. Every file is removed before it's
// written: writing into a hard link would change the last run's too.

export default class StoryboardReporter implements Reporter {
  private dir = process.env.STORYBOARD_DIR;
  private side = process.env.STORYBOARD_SIDE ?? "branch";
  private shotAt = process.env.STORYBOARD_RUN_AT;
  private tree = process.env.STORYBOARD_TREE;
  private setup = process.env.STORYBOARD_SETUP;
  private runs: FlowRun[] = [];

  onTestEnd(test: TestCase, result: TestResult) {
    if (!this.dir || result.status === "skipped") return;
    const section = basename(test.location.file).replace(/\.spec\.ts$/, "");
    const viewport = test.parent.project()?.name ?? "";
    // The frames' pictures, attached as bytes (frame.ts). A carried flow's folder goes first.
    const folder = join(
      this.dir,
      this.side,
      "frames",
      `${section}-${viewport}-${test.title}`.replace(/[^\w.-]+/g, "-"),
    );
    rmSync(folder, { recursive: true, force: true });
    const pngs = new Map<string, string>();
    // The placeholders each frame pictures (frame.ts), by its number.
    const placeholders = new Map<number, PlaceholderText[]>();
    let opened: string[] | undefined;
    for (const a of result.attachments) {
      if (a.name === "opened" && a.body) {
        opened = JSON.parse(a.body.toString("utf8"));
        continue;
      }
      if (a.name.startsWith("placeholders ") && a.body) {
        placeholders.set(Number(a.name.slice("placeholders ".length)), JSON.parse(a.body.toString("utf8")));
        continue;
      }
      if (!a.name.startsWith("frame ") || !a.body) continue;
      const file = join(folder, `${a.name.split(":")[0].replace(" ", "-")}.png`);
      mkdirSync(folder, { recursive: true });
      writeFileSync(file, a.body);
      pngs.set(a.name.split(":")[0], relative(this.dir, file));
    }
    // The story's lines go with the frame after them; any after the last, with the flow.
    const frames: FlowRun["frames"] = [];
    let story: string[] = [];
    for (const a of test.annotations) {
      if (a.type === "story") story.push(a.description ?? "");
      if (a.type === "frame file") frames.at(-1)!.file = a.description;
      if (a.type === "frame path") frames.at(-1)!.path = a.description;
      if (a.type === "frame carried") frames.at(-1)!.carried = true;
      if (a.type !== "frame") continue;
      const seen = placeholders.get(frames.length + 1);
      frames.push({
        caption: a.description ?? "",
        png: pngs.get(`frame ${frames.length + 1}`),
        ...(story.length ? { story } : {}),
        ...(seen ? { placeholders: seen } : {}),
      });
      story = [];
    }
    this.runs.push({
      section,
      flow: test.title,
      viewport,
      line: test.location.line,
      status: result.status,
      error: result.error?.message?.split("\n")[0],
      frames,
      ...(story.length ? { end: story } : {}),
      shotAt: this.shotAt,
      ...(this.tree ? { tree: this.tree, setup: this.setup } : {}),
      ...(opened ? { opened, recording: RECORDING } : {}),
    });
  }

  onEnd() {
    if (!this.dir) return;
    const sideDir = join(this.dir, this.side);
    mkdirSync(sideDir, { recursive: true });
    const file = join(sideDir, "frames.json");
    const fresh: RunManifest = { frames: this.runs };
    // Only the branch's side carries: main-run holds what this run shot of main, and nothing else.
    const manifest =
      this.side === "branch" && existsSync(file) ? carryRuns(JSON.parse(readFileSync(file, "utf8")), fresh) : fresh;
    rmSync(file, { force: true });
    writeFileSync(file, JSON.stringify(manifest, null, 2));
  }
}
