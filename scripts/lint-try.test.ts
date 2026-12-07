import { describe, expect, it } from "vitest";
import { isTest, oxlintName, parseTry, report, tally, tryConfig } from "./lint-try.mjs";

describe("parseTry", () => {
  it("takes each rule as an error, by oxlint's name, with its options as JSON, and the files after --", () => {
    expect(
      parseTry(["no-console", 'eqeqeq=["always"]', '@typescript-eslint/no-unnecessary-condition={"x":true}']),
    ).toEqual({
      rules: {
        "eslint/no-console": "error",
        "eslint/eqeqeq": ["error", "always"],
        "typescript/no-unnecessary-condition": ["error", { x: true }],
      },
      files: ["."],
    });
    expect(parseTry(["no-console", "--", "lib", "app"]).files).toEqual(["lib", "app"]);
    expect(parseTry(["no-console", "--"]).files).toEqual(["."]);
  });

  it("needs a rule", () => {
    expect(() => parseTry([])).toThrow(/Name a rule/);
  });
});

describe("oxlintName", () => {
  it("names a rule by oxlint's plugin, whether ESLint's name or oxlint's is given", () => {
    expect(
      ["eqeqeq", "react-hooks/purity", "@next/next/no-img-element", "jsx-a11y/alt-text", "unicorn/no-null"].map(
        oxlintName,
      ),
    ).toEqual(["eslint/eqeqeq", "react/purity", "nextjs/no-img-element", "jsx-a11y/alt-text", "unicorn/no-null"]);
  });
});

describe("tally and report", () => {
  it("counts each rule's lines in site code and in tests, and lists them", () => {
    const at = (line: number) => [{ span: { line } }];
    const diagnostics = [
      { filename: "lib/a.ts", code: "eslint(no-console)", message: "Unexpected console.", labels: at(3) },
      { filename: "lib/a.ts", code: "eslint(other)", message: "Not tried.", labels: at(4) },
      { filename: "lib/a.test.ts", code: "eslint(no-console)", message: "Unexpected console.", labels: at(9) },
      { filename: "app/b.tsx", code: "next(no-img-element)", message: "Use Image.", labels: at(2) },
    ];
    const tallies = tally(diagnostics, ["eslint/no-console", "eslint/eqeqeq", "nextjs/no-img-element"]);
    expect(report(tallies)).toBe(
      [
        "eslint/no-console: 1 in site code, 1 in tests",
        "  lib/a.ts:3 Unexpected console.",
        "  lib/a.test.ts:9 Unexpected console.",
        "",
        "eslint/eqeqeq: 0 in site code, 0 in tests",
        "",
        "nextjs/no-img-element: 1 in site code, 0 in tests",
        "  app/b.tsx:2 Use Image.",
      ].join("\n"),
    );
  });

  it("counts the tests' own code as tests", () => {
    expect(["tests/storyboard/a.ts", "lib/b.test.tsx", "lib/c.ts"].map(isTest)).toEqual([true, true, false]);
  });
});

describe("tryConfig", () => {
  it("adds the rules, and their plugins, to the site's config", () => {
    const config = tryConfig({ "unicorn/no-null": "error" });
    expect(config).toContain('import config from "./oxlint.config.mts"');
    expect(config).toContain('...["unicorn"]');
    expect(config).toContain('rules: {"unicorn/no-null":"error"}');
  });
});
