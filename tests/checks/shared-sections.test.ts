import { describe, expect, it } from "vitest";
import config from "../../oxlint.config.mts";
import { lintMadeUp } from "./oxlint";

// What the organisations' sites share, app/(sites)/_components/, reads no
// organisation's content (ORGANISATION_CONTENT in oxlint.config.mts): a
// section's words and pictures are handed in by each site's page. Tried on
// made-up files, with the repo's own settings.
const SHARED = "app/(sites)/_components/MadeUp.tsx";
const OWN = "app/(sites)/(pauseai-uk)/(march)/_components/MadeUp.tsx";

/** A file importing each of `imports`, one to a line, and using it. */
const importing = (imports: string[]) =>
  imports.map((line, i) => `${line}\nexport const y${i} = typeof x${i};`.replace(/\bx\b/g, `x${i}`)).join("\n") + "\n";

const IMPORTS = [
  'import { x } from "@/lib/content/pauseai-uk/march";',
  'import { x } from "@/lib/content/ai-treaty-now/march";',
  'import type { x } from "@/lib/content/pauseai-uk/march";',
  'import { x } from "@/lib/content/march-form";',
  'import { x } from "./classes";',
];

describe("the sites' shared sections", () => {
  const findings = lintMadeUp(config, { [SHARED]: importing(IMPORTS), [OWN]: importing(IMPORTS) }).filter((finding) =>
    finding.rule.endsWith("no-restricted-imports"),
  );
  /** The lines of `file` an import was refused on, counting from one import to the next. */
  const refused = (file: string) =>
    findings.filter((finding) => finding.file === file).map((finding) => IMPORTS[(finding.line - 1) / 2]);

  it("read no organisation's content, but its types and the words every site shares", () => {
    expect(refused(SHARED)).toEqual(IMPORTS.slice(0, 2));
    expect(findings.find((finding) => finding.file === SHARED)!.message).toContain("hands it in");
  });

  it("leave an organisation's own sections free to read its content", () => {
    expect(refused(OWN)).toEqual([]);
  });
});
