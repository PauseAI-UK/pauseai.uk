/**
 * Some words as a slug, the part of an address that names one thing: their
 * letters and numbers, accents taken off, in lower case with a hyphen
 * between each run of them. Empty for words with neither.
 */
export function slugOf(words: string): string {
  const plain = words.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return (plain.match(/[a-z0-9]+/g) ?? []).join("-");
}
