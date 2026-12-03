/**
 * Some words as a slug, the part of an address that names one thing: their
 * letters and numbers, accents taken off, in lower case with a hyphen
 * between each run of them. Empty for words with neither.
 */
export function slugOf(words: string): string {
  const plain = words.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  return (plain.match(/[a-z0-9]+/g) ?? []).join("-");
}

/** Whether `slug` is one slugOf could make: lower-case letters and numbers, with single hyphens between runs of them. */
export function isSlug(slug: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);
}

/** Words a suggested slug leaves out, as an address reads as well without them. */
const SMALL_WORDS = new Set(["a", "an", "the", "for", "of", "about", "to"]);

/** The longest a suggested slug gets. */
const LONGEST = 40;

/**
 * The slug a form suggests for a name, as it's in an address for good:
 * slugOf's words but the small ones, as many whole words as fit in LONGEST,
 * or the first cut to it. Keeps the small words when they're all there is.
 */
export function suggestedSlug(name: string): string {
  const all = slugOf(name).split("-");
  const kept = all.filter((word) => !SMALL_WORDS.has(word));
  const words = kept.length > 0 ? kept : all;
  let slug = words[0].slice(0, LONGEST);
  for (const word of words.slice(1)) {
    if (slug.length + 1 + word.length > LONGEST) break;
    slug += `-${word}`;
  }
  return slug;
}
