import { NextResponse } from "next/server";
import { writeLinkPath } from "@/lib/broadcasts/write-links.server";
import { currentSite } from "@/lib/site-url.server";

// A broadcast's link to write to their MP in a campaign
// (lib/broadcasts/write-links.server.ts): on to the campaign's page, with the
// reader's name and postcode filled in where the link's token finds them.

type Params = { params: Promise<{ token: string; slug: string }> };

export async function GET(_request: Request, { params }: Params): Promise<Response> {
  const here = await currentSite();
  const { token, slug } = await params;
  return NextResponse.redirect(here.url(await writeLinkPath(token, slug)), 303);
}
