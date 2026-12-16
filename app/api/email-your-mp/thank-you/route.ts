import { NextResponse } from "next/server";
import { readJsonIfAny } from "@/lib/server/json.server";
import { afterSending, chooseSecondSend } from "@/lib/campaigns/thank-you.server";

const text = (value: unknown) => (typeof value === "string" ? value : "");

/**
 * What a campaign's thank-you page asks of the letter just sent: what to
 * show of it, or to cancel its second send or ask for it again. A key
 * that's none is answered as one with nothing to show.
 */
export async function POST(request: Request) {
  const body = ((await readJsonIfAny(request)) ?? {}) as Record<string, unknown>;
  const key = text(body.key);
  switch (body.ask) {
    case "second-send":
      return NextResponse.json({ state: (await chooseSecondSend(key, body.wanted === true)) ?? null });
    default:
      return NextResponse.json((await afterSending(key)) ?? null);
  }
}
