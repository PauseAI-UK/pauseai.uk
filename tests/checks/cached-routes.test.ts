import { describe, expect, it } from "vitest";
import { serverSources } from "./server-code";
import { repoPath } from "../../scripts/parse.mjs";

// A route whose answer a CDN may keep ("public" in its Cache-Control) is
// kept by its path alone: Netlify's CDN, behind the Next.js runtime, leaves
// the query out of what it keys an answer by. So a route that reads its
// query, and is kept, gives every query the first one's answer. This fails
// on a route handler that does both.

/** How a route handler reads its query. */
const READS_QUERY = /\bsearchParams\b|\bnextUrl\.search\b|\brequest\.url\b|\breq\.url\b/;

/** A Cache-Control that lets a CDN keep the answer, wherever in the file it's written. */
const SHARED_CACHE = /["'`]public\b|\bs-maxage\b/;

describe("a route a CDN keeps", () => {
  it("doesn't read its query", () => {
    const both = serverSources()
      .filter((source) => /(^|\/)route\.ts$/.test(repoPath(source)))
      .filter((source) => READS_QUERY.test(source.text) && SHARED_CACHE.test(source.text))
      .map((source) => repoPath(source));
    expect(both).toEqual([]);
  });
});
