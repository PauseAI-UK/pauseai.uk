import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";

// A staff Server Action refreshes pages with refreshStaff(), never
// revalidatePath() itself. The sidebar's counts of what waits on each page are
// drawn by the signed-in layout, above any one page, and a change anywhere may
// move them, so refreshing a page under /staff alone leaves them as they were
// until a reload. refreshStaff() refreshes the whole staff layout, and any
// public page it's given.
const ROOT = join(__dirname, "..", "..", "app", "(staff)");
const HELPER = "staff/_components/ui/refresh-staff.ts";

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

it("refreshes staff pages only through refreshStaff()", () => {
  const revalidating = files(ROOT)
    .map((path) => relative(ROOT, path).split("\\").join("/"))
    .filter((name) => name !== HELPER && /\brevalidatePath\b/.test(readFileSync(join(ROOT, name), "utf8")));
  expect(revalidating, "Call refreshStaff() (app/(staff)/staff/_components/ui/refresh-staff.ts) instead").toEqual([]);
});

it("finds the helper it lets call revalidatePath()", () => {
  expect(readFileSync(join(ROOT, HELPER), "utf8")).toMatch(/\brevalidatePath\b/);
});
