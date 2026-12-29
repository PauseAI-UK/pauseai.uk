import { NextResponse } from "next/server";
import { DEEPMIND_LETTER_ASK, FRONTIER_AI_LETTER_ASK } from "@/lib/asks/asks";
import { signatories } from "@/lib/politicians/records.server";

type Params = { params: Promise<{ letter: string }> };

/**
 * The letters whose signatories are public, each its ask by its page's slug.
 * A list, not any campaign with a page, as one staff are still preparing has
 * a page too, and who has signed it isn't public yet.
 */
const PUBLIC_LETTERS = new Map([
  ["regulate-letter-pm", FRONTIER_AI_LETTER_ASK],
  ["dear-sir-demis-2025", DEEPMIND_LETTER_ASK],
]);

/**
 * The parliamentarians who signed one of our public letters, by its page's
 * slug, for other tools (docs/concepts/domain-concepts.md, "The signatories
 * API"). The slug is in the path, as a CDN keeps an answer by its path alone.
 */
export async function GET(_request: Request, { params }: Params) {
  const ask = PUBLIC_LETTERS.get((await params).letter);
  if (!ask) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(await signatories(ask), {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
