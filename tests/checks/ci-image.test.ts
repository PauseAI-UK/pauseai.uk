import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// CI's jobs with a browser run in CI's own image, tagged with its
// Dockerfile's hash by .github/workflows/ci-image.yml. So a change to the
// Dockerfile changes the tag every workflow must name, and this fails until
// each does.

const ROOT = join(__dirname, "..", "..");
const read = (file: string) => readFileSync(join(ROOT, file));

it("every workflow's image is the one its Dockerfile makes", () => {
  const hash = createHash("sha256").update(read(".github/ci-image/Dockerfile")).digest("hex").slice(0, 12);
  const workflows = readdirSync(join(ROOT, ".github", "workflows")).filter((name) => name.endsWith(".yml"));
  const images = new Set(
    workflows.flatMap(
      (name) =>
        read(`.github/workflows/${name}`)
          .toString()
          .match(/ghcr\.io\/pauseai-uk\/ci:[\w.]+/g) ?? [],
    ),
  );
  expect([...images]).toEqual([`ghcr.io/pauseai-uk/ci:${hash}`]);
});
