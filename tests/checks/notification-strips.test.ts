import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { NOTIFICATION_KINDS, type NotificationKind } from "@/lib/notifications/kinds";
import { partOf, type StaffPartId } from "@/lib/staff-sections";

// A notification's strip shows only through the staff page's frame: the
// page names its kinds (stripsOnPage, stripsOnRecord in
// lib/notifications/records.server.ts), and Page puts PageStrips under its head, in
// the kind's own words. So no page can leave a kind out, nor show something
// a notification covers in words of its own (docs/code-rules.md,
// "Pages").
const ROOT = join(__dirname, "..", "..");
const PAGE_STRIPS = "app/(staff)/staff/_components/oversight/PageStrips.tsx";
const NOTIFICATION_STRIPS = "app/(staff)/staff/_components/notifications/NotificationStrips.tsx";

/** Every .ts and .tsx file under `dir` that isn't a test, by its path from the repo's root. */
function codeFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return codeFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const APP = codeFiles("app").map((file) => [file, readFileSync(join(ROOT, file), "utf8")] as const);

/** The files of `files` that import `name` from a module whose path ends in `from`. */
const importing = (files: readonly (readonly [string, string])[], name: string, from: string) =>
  files
    .filter(([, text]) =>
      [...text.matchAll(/import\s+(?:type\s+)?([^;]*?)\s+from\s+"([^"]+)"/g)].some(
        ([, names, path]) => path.endsWith(from) && new RegExp(`(^|[{,\\s])${name}([,}\\s]|$)`).test(names),
      ),
    )
    .map(([file]) => file);

/** The `<Strip …>` tags in `text`, each to its end, past any braces inside it. */
function stripTags(text: string): string[] {
  return [...text.matchAll(/<Strip\b/g)].map((match) => {
    let depth = 0;
    for (let i = match.index; i < text.length; i++) {
      if (text[i] === "{") depth++;
      else if (text[i] === "}") depth--;
      else if (text[i] === ">" && depth === 0) return text.slice(match.index, i + 1);
    }
    return text.slice(match.index);
  });
}

/** Whether a Strip's tag is a notification's look: blue, with a button or link at its right. */
const notificationLook = (tag: string) => /\btone="blue"/.test(tag) && /\baction=/.test(tag);

/** The page.tsx of a part's list, by its path. */
const pageFile = (id: StaffPartId) => `app/(staff)/staff/(signed-in)${partOf(id).href.slice("/staff".length)}/page.tsx`;

describe("notification strips", () => {
  it("are loaded and drawn by PageStrips alone", () => {
    expect(importing(APP, "stripsOf", "notifications/records.server")).toEqual([PAGE_STRIPS]);
    const drawing = importing(APP, "NotificationStrips", "/NotificationStrips").filter(
      (file) => !/\.gallery(\.client)?\.tsx$/.test(file),
    );
    expect(drawing).toEqual([PAGE_STRIPS]);
  });

  it("have a look no other strip has: blue, with an action", () => {
    const lookalikes = APP.filter(([file]) => file !== NOTIFICATION_STRIPS).flatMap(([file, text]) =>
      stripTags(text)
        .filter(notificationLook)
        .map((tag) => `${file}: ${tag.replace(/\s+/g, " ")}`),
    );
    expect(lookalikes).toEqual([]);
  });

  it("tells a notification's look from a strip's that says how something stands", () => {
    expect(notificationLook('<Strip tone="blue" action={<a href="/x">Review</a>}>')).toBe(true);
    expect(notificationLook('<Strip\n  tone="blue"\n  action={review}\n>')).toBe(true);
    expect(notificationLook('<Strip tone="red" action={resume}>')).toBe(false);
    expect(notificationLook('<Strip tone="blue" waiting>')).toBe(false);
    expect(stripTags('<Strip tone="blue" action={<b>{x}</b>}>Hi</Strip>')).toEqual([
      '<Strip tone="blue" action={<b>{x}</b>}>',
    ]);
    expect(stripTags("<Strip tone={tone")).toEqual(["<Strip tone={tone"]);
  });

  it("show on the list of every part a kind's strips wait in, named by the part", () => {
    const pages = new Set(
      Object.values(NOTIFICATION_KINDS as Record<string, NotificationKind>).flatMap((kind) =>
        kind.strip === "listed" || kind.part === "me" ? [] : [kind.part],
      ),
    );
    const missing = [...pages].filter((id) => {
      const file = pageFile(id);
      return !existsSync(join(ROOT, file)) || !readFileSync(join(ROOT, file), "utf8").includes(`stripsOnPage("${id}"`);
    });
    expect(missing).toEqual([]);
  });

  it("finds the files that import a name, and only from where it's said", () => {
    const files = [
      ["a.tsx", 'import { stripsOf, type X } from "@/lib/notifications/records.server";'],
      ["b.tsx", 'import { stripsOfAll } from "@/lib/notifications/records.server";'],
      ["c.tsx", 'import { stripsOf } from "./elsewhere";'],
      ["d.tsx", 'import NotificationStrips from "../notifications/NotificationStrips";'],
    ] as const;
    expect(importing(files, "stripsOf", "notifications/records.server")).toEqual(["a.tsx"]);
    expect(importing(files, "NotificationStrips", "/NotificationStrips")).toEqual(["d.tsx"]);
    expect(relative(ROOT, join(ROOT, pageFile("politicians/mailings")))).toBe(
      "app/(staff)/staff/(signed-in)/politicians/mailings/page.tsx",
    );
  });
});
