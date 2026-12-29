import { NextResponse, type NextRequest } from "next/server";
import { signatories } from "@/lib/politicians/records.server";
import { DEEPMIND_LETTER_ASK, FRONTIER_AI_LETTER_ASK } from "@/lib/asks/asks";
import { problem } from "@/lib/server/problems.server";
import { serverProblems } from "@/lib/server/copy";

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
 * The parliamentarians who signed one of our public letters, picked by its
 * page's slug with ?campaign=. Without one, or with an empty one, it's the
 * letter to the Prime Minister, for the list on /campaigns
 * (docs/concepts/domain-concepts.md, "The signatories API").
 */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campaign");
  try {
    const ask = slug ? PUBLIC_LETTERS.get(slug) : FRONTIER_AI_LETTER_ASK;
    if (!ask) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(await signatories(ask), {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (error) {
    problem(serverProblems.signatoriesUnread(), error);
    return NextResponse.json({ error: "Couldn't read the signatories" }, { status: 500 });
  }
}
