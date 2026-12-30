import { expect, it } from "vitest";
import { reached } from "./reached";

// What next.config.ts imports is loaded before the site's `@/` imports
// resolve: Next reads the alias in next.config.ts itself, but in a file that
// one imports, however far down, it looks for `@/lib/x` as `./lib/x`, and
// fails with "Cannot find module './lib/x'", which names neither. So those
// files import by relative paths, or types alone, which are gone by then.
it("no file next.config.ts imports has an import by @/, but for its types", () => {
  const files = reached(["next.config.ts"]);
  expect(files.size).toBeGreaterThan(1);
  files.delete("next.config.ts");
  const wrong = [...files].flatMap(([file, specs]) =>
    specs.filter((spec) => spec.startsWith("@/")).map((spec) => `${file} imports ${spec}: write it as a relative path`),
  );
  expect(wrong).toEqual([]);
});
