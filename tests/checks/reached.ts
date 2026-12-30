import { readFileSync } from "node:fs";
import { importsOf, resolveImport } from "@/scripts/storyboard-reach.mjs";

/**
 * Every file of the repo that `entries` reach by imports that run, and what
 * each imports, as written. `follow` leaves out an import that isn't to be
 * followed, by the file, its text and the import. For a check of what a few
 * files stand on, as importGraph() parses the whole repo.
 */
export function reached(
  entries: string[],
  follow: (file: string, text: string, spec: string) => boolean = () => true,
): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const queue = [...entries];
  for (const file of queue) {
    if (found.has(file)) continue;
    const text = readFileSync(file, "utf8");
    const specs = importsOf(file, text).filter((spec) => follow(file, text, spec));
    found.set(file, specs);
    for (const spec of specs) {
      const to = resolveImport(process.cwd(), file, spec);
      if (to && /\.([cm]?[jt]sx?)$/.test(to)) queue.push(to);
    }
  }
  return found;
}
