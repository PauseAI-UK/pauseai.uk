import { NextResponse } from "next/server";
import { DEEPMIND_LETTER_ASK } from "@/lib/asks/asks";
import { launchedLetterAsk } from "@/lib/campaigns/made-campaigns.server";
import { signatories } from "@/lib/politicians/records.server";

type Params = { params: Promise<{ letter: string }> };

/** The letter to Sir Demis Hassabis, which has a page but isn't a campaign, by its page's slug. */
const DEMIS_LETTER = { slug: "dear-sir-demis-2025", ask: DEEPMIND_LETTER_ASK };

/**
 * The parliamentarians who signed one of our letters, a launched campaign's
 * or the one to Sir Demis, by its page's slug, for other tools
 * (docs/concepts/domain-concepts.md, "The signatories API"). The slug is in
 * the path, as a CDN keeps an answer by its path alone.
 */
export async function GET(_request: Request, { params }: Params) {
  const { letter } = await params;
  const ask = letter === DEMIS_LETTER.slug ? DEMIS_LETTER.ask : await launchedLetterAsk(letter);
  if (!ask) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(await signatories(ask), {
    headers: { "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
