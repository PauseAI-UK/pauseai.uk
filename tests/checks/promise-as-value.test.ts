import parser from "@typescript-eslint/parser";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import { SITE_PLUGIN } from "../../eslint.config.mjs";

// The rule that refuses a promise used where its value was meant
// (PROMISE_AS_VALUE in eslint.config.mjs), on a made-up file, typed as one
// outside the project, as made-up files have no place in it.
const eslint = new ESLint({
  overrideConfigFile: true,
  overrideConfig: [
    {
      files: ["**/*.ts"],
      languageOptions: {
        parser,
        parserOptions: { projectService: { allowDefaultProject: ["tmp/*.ts"] }, tsconfigRootDir: process.cwd() },
      },
      plugins: { site: SITE_PLUGIN },
      rules: { "site/promise-as-value": "error" },
    },
  ],
});

// Typing a file the first time takes a few seconds, more beside the gate's other checks.
describe("a promise used as a value", { timeout: 60_000 }, () => {
  it("is refused in Boolean() and on the left of ??, and neither its awaited value nor one that may be text is", async () => {
    const code = [
      'async function later(): Promise<string | undefined> { return "a"; }',
      "const maybe = Math.random() > 1 ? later() : undefined;",
      "export const always = Boolean(later());",
      'export const never = later() ?? "";',
      'export const either = maybe ?? "";',
      "export const known = Boolean(await later());",
      'export const fallback = (await later()) ?? "";',
      'export const plain = Boolean("x");',
      'const node = Math.random() > 1 ? later() : "text";',
      'export const mixed = node ?? "";',
      "export const any = Boolean(node);",
    ];
    const [result] = await eslint.lintText(code.join("\n"), { filePath: "tmp/promise-as-value.ts" });
    expect(result.messages.map((message) => [message.line, message.messageId])).toEqual([
      [3, "boolean"],
      [4, "nullish"],
      [5, "nullish"],
    ]);
  });
});
