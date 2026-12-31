// A made-up conference's events, for the flows about conferences: the days
// of a PauseCon on the flow's Luma calendar, with their guests, which the
// Luma import copies, and people signing up by its form.
import { staffHref } from "@/lib/staff-links";
import { expect, type Page } from "@playwright/test";
import { PAUSECON_LOBBY_CAMPAIGN, type PauseConDay as FormDay } from "@/lib/conferences/pausecon-uk-2027";
import type { FlowLumaEvent } from "@/lib/server/fixtures/flow-luma";
import { runSql } from "@/scripts/fresh-database.mjs";
import { BASE } from "./fixtures";
import { addRowTo } from "./rows";
import { lumaEvent, lumaGuest } from "./supporter-steps";

/** PauseCon's events on Luma: five over four days, all private for now, the panel's guests needing approval. */
export const PAUSECON = {
  saturday: { id: "evt-pausecon-saturday", name: "PauseCon: training and canvassing", at: "2027-02-27T10:00:00Z" },
  sunday: { id: "evt-pausecon-sunday", name: "PauseCon: talks and workshops", at: "2027-02-28T10:00:00Z" },
  panel: { id: "evt-pausecon-panel", name: "PauseCon: special guest panel", at: "2027-02-28T18:30:00Z" },
  monday: { id: "evt-pausecon-monday", name: "PauseCon: talks, workshops and posters", at: "2027-03-01T09:30:00Z" },
  lobby: { id: "evt-pausecon-lobby", name: "PauseCon: lobbying MPs in Parliament", at: "2027-03-02T11:00:00Z" },
} as const;

export type PauseConDay = keyof typeof PAUSECON;

/** Someone's place at one of PauseCon's days, as Luma holds it: waiting for approval if `pending`, registered `at`. */
export type LumaPlace = {
  day: PauseConDay;
  name: string;
  email: string;
  pending?: boolean;
  /** When they registered; the default is before the flow starts. */
  at?: string;
  /** Their Luma user, when they're one of the fixture's; else one is made from their address. */
  user?: string;
};

/**
 * PauseCon's five events on Luma, at Friends House, tagged London, private
 * for now, the panel's guests needing approval, with `places` as their
 * guests; for the flow to put on its calendar (importFromLuma).
 */
export function pauseConOnLuma(places: LumaPlace[] = []): FlowLumaEvent[] {
  return Object.entries(PAUSECON).map(([day, event]) =>
    lumaEvent(
      event.id,
      event.name,
      event.at,
      { address: "Friends House", city: "London" },
      {
        visibility: "private",
        require_approval: day === "panel",
        tags: [{ id: "tag-fixture-london", name: "London" }],
        guests: places
          .filter((place) => place.day === day)
          .map((place) => lumaGuest(event.id, place, place.at ?? "2026-10-04T10:00:00Z", place.pending)),
      },
    ),
  );
}

/** PauseCon UK 2027 itself, made by `by`, who watches it, with all five events and the nights around them: its staff page. */
export function addPauseCon(database: string, by: string): string {
  const { id } = addRowTo(database, "conferences", {
    slug: "pausecon-uk-2027",
    name: "PauseCon UK 2027",
    nights: ["2027-02-26", "2027-02-27", "2027-02-28", "2027-03-01", "2027-03-02"],
    created_by: by,
  });
  addRowTo(database, "watchers", { conference_id: id, email: by, why: "created" });
  runSql(
    database,
    `INSERT INTO conference_events (conference_id, luma_event_id)
     SELECT ${id}, e.id FROM luma_events e WHERE e.id LIKE 'evt-pausecon-%'`,
  );
  return staffHref.conference(id);
}

/**
 * The lobby's campaign, made on the staff site by `by`, its letter
 * published: asking the reader's MP to meet them in Parliament.
 */
export function addLobbyCampaign(database: string, by: string): void {
  addRowTo(database, "campaigns", {
    slug: PAUSECON_LOBBY_CAMPAIGN,
    title: "Meet me in Parliament on 2 Mar 2027",
    created_by: by,
    created_at: new Date("2026-12-01T10:00:00Z"),
  });
  const paragraph = (...content: object[]) => ({ type: "paragraph", content });
  const text = (words: string) => ({ type: "text", text: words });
  const field = (name: string) => ({ type: "field", attrs: { field: name } });
  addRowTo(database, "campaign_letters", {
    campaign: PAUSECON_LOBBY_CAMPAIGN,
    subject: "Will you meet me in Parliament on 2 March?",
    body: {
      type: "doc",
      content: [
        paragraph(text("Dear "), field("salutation"), text(",")),
        paragraph(
          text("As your constituent in "),
          field("constituency"),
          text(", I will be in Parliament on 2 March with PauseAI UK, and I would like to meet you there."),
        ),
        paragraph(field("sender")),
      ],
    },
    updated_by: by,
    published_at: new Date("2026-12-01T10:00:00Z"),
    published_by: by,
  });
}

/** Someone signing up for PauseCon by its form: the days they choose, whether they need a bed, and their number. */
export type PauseConSignup = {
  name: string;
  email: string;
  days: FormDay[];
  bed: boolean;
  /** For someone who chooses the lobby. */
  address?: string;
  /** Their mobile, one of their own, as two sign-ups with one number are linked to one supporter. */
  phone?: string;
  /** Their Yes to the march, which signs them up for it; No unless given. */
  march?: boolean;
};

/** Signs `person` up as the form does, without a page: what the form posts, to the route it posts to. */
export async function signUpByForm(page: Page, person: PauseConSignup) {
  const res = await page.request.post(`${BASE}/api/pausecon-uk-2027/sign-up`, {
    data: {
      turnstileToken: "fixture-token",
      days: person.days,
      bed: person.bed ? "yes" : "no",
      name: person.name,
      email: person.email,
      phone: person.phone ?? "07700 900123",
      uk: "yes",
      postcode: "SW1A 1AA",
      address: person.address ?? "",
      conduct: true,
      adult: "yes",
      involved: "I've flyered with the London group since the summer.",
      concerned: "Nobody knows how to control what the labs are racing to build.",
      why: "To meet the others, and to learn to lobby my MP.",
      march: person.march ? "yes" : "no",
    },
  });
  expect(await res.json()).toMatchObject({ ok: true });
}
