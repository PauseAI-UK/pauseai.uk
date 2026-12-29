import { NextResponse, type NextRequest } from "next/server";
import { signatories } from "@/lib/politicians/records.server";
import { DEEPMIND_LETTER_ASK, FRONTIER_AI_LETTER_ASK } from "@/lib/asks/asks";
import { siteCampaign } from "@/lib/campaigns/made-campaigns.server";
import { problem } from "@/lib/server/problems.server";
import { serverProblems } from "@/lib/server/copy";

/** The letter to Sir Demis Hassabis, which has a page but isn't a campaign, by its page's slug. */
const DEMIS_LETTER = { slug: "dear-sir-demis-2025", ask: DEEPMIND_LETTER_ASK };

/** The ask whose signatures a letter's page lists, by the page's slug: undefined for none. */
async function askOf(slug: string): Promise<string | undefined> {
  if (slug === DEMIS_LETTER.slug) return DEMIS_LETTER.ask;
  return (await siteCampaign(slug))?.ask;
}

/**
 * The parliamentarians who signed one of our letters, picked by its page's
 * slug with ?campaign=: a campaign that makes an ask, or the letter to Sir
 * Demis. Without one, or with an empty one, it's the letter to the Prime
 * Minister, for the list on /campaigns (docs/concepts/domain-concepts.md, "The
 * signatories API").
 */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("campaign");
  try {
    const ask = slug ? await askOf(slug) : FRONTIER_AI_LETTER_ASK;
    if (!ask) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.json(await signatories(ask), {
      headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
    });
  } catch (error) {
    problem(serverProblems.signatoriesUnread(), error);
    return NextResponse.json({ error: "Couldn't read the signatories" }, { status: 500 });
  }
}
