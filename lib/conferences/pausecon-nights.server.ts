import "server-only";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { keepNights, nightsLinkOf, type NightsLink } from "./beds.server";
import { PAUSECON_SLUG } from "./pausecon-uk-2027";
import { checkPauseConNights, offeredNights, type NightsOpened, type NightsResult } from "./pausecon-nights";

// PauseCon UK 2027's nights form on the server: what a link opens, and
// keeping what the form sent.

/** What PauseCon's nights form that `token` opens shows (NightsLink); undefined for a link that's no one's. */
export function pauseConNightsLink(token: string): Promise<NightsLink | undefined> {
  return nightsLinkOf(PAUSECON_SLUG, token);
}

/** What PauseCon's nights page shows for the link with `token` (NightsOpened). */
export async function pauseConNightsOpened(token: string): Promise<NightsOpened> {
  const link = await pauseConNightsLink(token);
  if (!link) return "broken";
  return link.sent ? "sent" : { offered: offeredNights(link.offered, await currentOrganisation()) };
}

/**
 * Keeps what the nights form sent, by the token of the link it was opened
 * from, once it's checked against the nights the conference offers.
 */
export async function sendPauseConNights(input: unknown): Promise<NightsResult> {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const token = typeof raw.token === "string" ? raw.token : "";
  const link = token ? await pauseConNightsLink(token) : undefined;
  if (!link) return { ok: false, reason: "gone" };
  const check = checkPauseConNights(raw, link.offered);
  if (!check.ok) return check;
  return keepNights(PAUSECON_SLUG, token, check.nights, check.answers);
}
