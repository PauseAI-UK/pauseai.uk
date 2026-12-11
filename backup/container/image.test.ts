import { readdir, readFile } from "node:fs/promises";
import { join, matchesGlob } from "node:path";
import { describe, expect, it } from "vitest";

const BACKUP = join(import.meta.dirname, "..");

// The files the image builds from container/: what the Dockerfile's COPY
// lines name, less what .dockerignore leaves out of the build context.
async function filesInImage(): Promise<string[]> {
  const dockerfile = await readFile(join(BACKUP, "Dockerfile"), "utf8");
  const sources = dockerfile
    .split("\n")
    .filter((line) => line.startsWith("COPY "))
    .flatMap((line) =>
      line
        .split(/\s+/)
        .slice(1, -1)
        .filter((word) => !word.startsWith("--")),
    );
  const ignored = (await readFile(join(BACKUP, ".dockerignore"), "utf8").catch(() => ""))
    .split("\n")
    .filter((line) => line !== "" && !line.startsWith("#"));
  const files = (await readdir(join(BACKUP, "container"))).map((name) => `container/${name}`);
  return files.filter(
    (file) =>
      sources.some((source) => source === file || (source.endsWith("/") && file.startsWith(source))) &&
      !ignored.some((pattern) => matchesGlob(file, pattern)),
  );
}

describe("the container's image", () => {
  it("has every file in container/ but the tests and their helper", async () => {
    const files = (await readdir(join(BACKUP, "container"))).map((name) => `container/${name}`);
    const expected = files.filter((file) => !file.endsWith(".test.ts") && file !== "container/test-database.ts");
    expect((await filesInImage()).sort()).toEqual(expected.sort());
  });
});
