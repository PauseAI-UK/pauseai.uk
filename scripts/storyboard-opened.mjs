// What a flow's record of what it opened (tests/storyboard/fixtures.ts) holds
// besides paths, for scripts/storyboard-reach.mjs to read. A file of its
// own, as the storyboard's workers import it, and the reach map imports
// TypeScript's compiler.
//
// Plain JavaScript, as scripts/storyboard-reach.mjs imports it with Node.

/** What an entry for an organisation starts with: no path does, as each starts with a slash. */
const AS_ORGANISATION = "as organisation ";

/** The entry saying the flow made a request that was answered as the organisation whose slug is `slug`. */
export const asOrganisation = (slug) => `${AS_ORGANISATION}${slug}`;

/** The slug of the organisation an entry says a request was answered as, or undefined for any other entry. */
export const organisationOf = (entry) =>
  entry.startsWith(AS_ORGANISATION) ? entry.slice(AS_ORGANISATION.length) : undefined;
