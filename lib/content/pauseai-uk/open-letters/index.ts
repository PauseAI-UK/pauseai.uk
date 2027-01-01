import type { OpenLetter } from "@/lib/open-letters/open-letters";
import { cambridgeLetter } from "./cambridge";
import { oxfordLetter } from "./oxford";

/** Every open letter on the site, by the name its form is sent with. Another university's letter is another entry. */
export const OPEN_LETTERS = {
  cambridge: cambridgeLetter,
  oxford: oxfordLetter,
} as const satisfies Record<string, OpenLetter>;
export type OpenLetterName = keyof typeof OPEN_LETTERS;

/** The letter called `name`, which came from a browser; undefined for none. */
export function letterNamed(name: string): OpenLetter | undefined {
  return Object.hasOwn(OPEN_LETTERS, name) ? OPEN_LETTERS[name as OpenLetterName] : undefined;
}
