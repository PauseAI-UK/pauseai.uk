import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// A privacy policy says when it was last updated, and nothing else makes
// that date move when its words do: a paragraph gets added and the page
// goes on saying the old date. So each policy's words are recorded here as
// they stood on each date it has given. A change to the words fails until
// the page's date is set to the day the change goes out, and that date and
// the words' new mark are added to its list.

/** A policy's page, and each date it has said it was last updated, oldest first, with the mark of its words then. */
const POLICIES: { file: string; versions: { updated: string; words: string }[] }[] = [
  {
    file: "app/(sites)/pauseai-uk/(site)/privacy/_components/PrivacyPolicy.tsx",
    versions: [
      { updated: "19 November 2026", words: "a9acefa8d71f2877" },
      { updated: "18 December 2026", words: "38fb406ed05ea918" },
      { updated: "22 December 2026", words: "68c7ae0abce4521c" },
      { updated: "30 December 2026", words: "a822d00788af559f" },
      { updated: "31 December 2026", words: "15a6af14cfac026d" },
    ],
  },
  {
    file: "app/(sites)/safeai-us/privacy/page.tsx",
    versions: [
      { updated: "18 December 2026", words: "78aeb99b1eed8239" },
      { updated: "22 December 2026", words: "b4ec46f026f97986" },
      { updated: "30 December 2026", words: "09273b5bcaf0a964" },
    ],
  },
];

/** The date a policy's page says it was last updated. */
const DATE_LINE = /Last updated: (\d{1,2} [A-Z][a-z]+ \d{4})/;

/** The mark of a policy's words: of its page but for the date, however its lines are wrapped. */
function markOf(source: string): string {
  const words = source.replace(DATE_LINE, "Last updated:").replace(/\s+/g, " ");
  return createHash("sha256").update(words).digest("hex").slice(0, 16);
}

describe("a privacy policy's date", () => {
  it.each(POLICIES)("moves when the words of $file change", ({ file, versions }) => {
    const source = readFileSync(file, "utf8");
    const says = DATE_LINE.exec(source)?.[1];
    const latest = versions.at(-1)!;
    const words = markOf(source);
    expect(
      { updated: says, words },
      `${file} has changed since ${latest.updated}. Set its "Last updated" to the day the change goes out, and add { updated: "<that day>", words: "${words}" } to its versions in tests/checks/privacy-policy-dates.test.ts`,
    ).toEqual(latest);
  });

  it.each(POLICIES)("is later each time the words of $file changed", ({ versions }) => {
    const days = versions.map(({ updated }) => Date.parse(`${updated} UTC`));
    expect(days.every((day) => !Number.isNaN(day))).toBe(true);
    expect(days).toEqual([...new Set(days)].toSorted((a, b) => a - b));
    expect(new Set(versions.map(({ words }) => words)).size).toBe(versions.length);
  });
});
