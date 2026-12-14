import { NextResponse, type NextRequest } from "next/server";
import { signatories, type Signatory } from "@/lib/politicians/records.server";
import { FRONTIER_AI_LETTER_ASK } from "@/lib/asks/asks";
import { demisLetterApiSignatories } from "@/lib/content/pauseai-uk/dear-sir-demis-2025";
import { problem } from "@/lib/server/problems.server";
import { serverProblems } from "@/lib/server/copy";

// Each campaign's signatories, by its page's slug. Without ?campaign=, or with
// an empty one, it's the letter to the Prime Minister, for the list on /campaigns.
const CAMPAIGNS: Record<string, () => Promise<Signatory[]>> = {
  "regulate-letter-pm": () => signatories(FRONTIER_AI_LETTER_ASK),
  "dear-sir-demis-2025": async () => demisLetterApiSignatories(),
};

/** The parliamentarians who signed one of our letters (docs/domain-concepts.md, "The signatories API"). */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campaign") || "regulate-letter-pm";
  if (!Object.hasOwn(CAMPAIGNS, slug)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    return NextResponse.json(await CAMPAIGNS[slug](), {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (error) {
    problem(serverProblems.signatoriesUnread(), error);
    return NextResponse.json({ error: "Couldn't read the signatories" }, { status: 500 });
  }
}
