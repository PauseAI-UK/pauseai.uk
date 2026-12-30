import { MARCHES } from "@/lib/marches";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { WITHOUT_EVENTS } from "@/tests/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import SupporterDetails from "./SupporterDetails";
import { exampleMemberDetails, exampleSupporter, exampleSupporterDetails } from "./SupportersTable.examples";
import { supportersCopy } from "./copy";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { lettersCopy } from "../letters/copy";

/** Opens every folded part of the page, such as a supporter's history. */
function openHistory() {
  for (const details of document.querySelectorAll("details")) details.open = true;
}

describe("SupporterDetails", () => {
  it("lists their events by when each starts, latest first, one no longer copied last, undated", async () => {
    const [registered] = exampleSupporterDetails.activity.filter((a) => a.kind === "luma-registered");
    const activity = [
      { ...registered, title: "Earlier", eventAt: new Date("2026-09-01T18:00:00Z") },
      { ...registered, title: "Gone", eventAt: null },
      { ...registered, title: "Later", eventAt: new Date("2026-11-01T18:00:00Z") },
    ];
    await render(
      <SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={{ ...exampleSupporterDetails, activity }} />,
    );
    const events = page.getByRole("region", { name: supportersCopy.supporters.detail.eventsTitle, exact: false });
    expect(
      [...events.element().querySelectorAll("tbody tr")].map((tr) =>
        [...(tr as HTMLTableRowElement).cells].slice(2).map((td) => td.textContent),
      ),
    ).toEqual([
      ["Later", "1 Nov 2026"],
      ["Earlier", "1 Sept 2026"],
      ["Gone", "–"],
    ]);
  });

  it("leaves a conference's events to the card of their sign-ups, but for one they host", async () => {
    const [registered] = exampleSupporterDetails.activity.filter((a) => a.kind === "luma-registered");
    const at = new Date("2027-02-27T10:00:00Z");
    const activity: typeof exampleSupporterDetails.activity = [
      // An event the Luma import no longer copies: no page of ours, so its page on Luma.
      { ...registered, title: "The march", href: "https://luma.com/march", eventAt: null, eventId: null },
      { ...registered, title: "PauseCon: Saturday", href: "https://luma.com/saturday", eventAt: at },
      { ...registered, kind: "luma-hosted", title: "PauseCon: panel", href: "https://luma.com/panel", eventAt: at },
      { ...registered, title: "No link", href: null, eventAt: new Date("2026-01-01T12:00:00Z"), eventId: null },
    ];
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{ ...exampleSupporterDetails, activity }}
        signupEvents={["https://luma.com/saturday", "https://luma.com/panel"]}
      />,
    );
    const events = page.getByRole("region", { name: supportersCopy.supporters.detail.eventsTitle, exact: false });
    expect(
      [...events.element().querySelectorAll("tbody tr")].map((tr) => (tr as HTMLTableRowElement).cells[2].textContent),
    ).toEqual(["PauseCon: panel", "No link", "The march"]);
    await expect
      .element(events.getByRole("link", { name: "The march" }))
      .toHaveAttribute("href", "https://luma.com/march");
    await expect
      .element(events.getByRole("link", { name: "PauseCon: panel" }))
      .toHaveAttribute("href", "/staff/outreach/events/evt-fixture-manchester-social");
    await expect.element(events.getByRole("link", { name: "No link" })).not.toBeInTheDocument();
  });

  it("shows the band, whether we can contact them, their events and letters, then the history and all we hold", async () => {
    const copy = supportersCopy.supporters;
    const first = await render(
      <SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={exampleSupporterDetails} />,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "Jane Example" })).toBeVisible();
    // In the band over the card: where she is, from her postcode, on a map; her MP; when she was active, and
    // how she first came; and how many events and letters, as plain numbers, the tables being just below.
    const band = page.getByText(copy.detail.theirMp).element().closest("[class^=_band_]")!;
    expect(band.querySelector("svg circle")).not.toBeNull();
    await expect.element(page.getByText("Manchester, England", { exact: true })).toBeVisible();
    await expect
      .element(page.getByText(copy.detail.placeFrom.postcode("M1 1AE", "postcode"), { exact: true }))
      .toBeVisible();
    expect(band.querySelector("a[href='/staff/politicians/people/1']")!.textContent).toBe("Polly Placeholder");
    expect(band.textContent).toContain("Manchester Central · Labour (Co-op)");
    expect(band.textContent).toContain(copy.detail.firstCame.luma);
    const counts = band.querySelector("[class*=counts]")!;
    expect(counts.querySelector("a")).toBeNull();
    expect([...counts.children].map((count) => count.textContent)).toEqual([
      `1 ${copy.detail.eventsCounted(1)}`,
      `1 ${copy.detail.lettersCounted(1)}`,
    ]);
    // Everything we hold, folded at the foot: each value as a source gave it, what it is, from where, and when.
    openHistory();
    const held = [...document.getElementById("everything")!.closest("details")!.querySelectorAll("tbody tr")].map(
      (tr) => [...(tr as HTMLTableRowElement).cells].map((td) => td.textContent),
    );
    expect(held).toContainEqual(["1 Mar 2026", copy.detail.emails, "jane@example.com", copy.sources.luma]);
    // The first line of her address, from the letter she wrote, as the source that has it gave it.
    expect(held).toContainEqual([
      "5 Oct 2026",
      copy.detail.addressFirstLine,
      "1 Example Street",
      copy.sources["email-your-mp"],
    ]);
    expect(held.filter(([, what]) => what === copy.detail.addressFirstLine)).toHaveLength(1);
    expect(held.map(([, what, value]) => [what, value])).toEqual(
      expect.arrayContaining([
        [copy.detail.postcode, "M1 1AE"],
        // Her number, given to Luma, is one we may not use since she unsubscribed: marked, and no link.
        [copy.detail.phone, `07700 900001 ${copy.detail.unusable}`],
      ]),
    );
    await expect.element(page.getByRole("link", { name: "07700 900001" })).not.toBeInTheDocument();
    // Beside the profile, her events and her letters, a table each.
    // The event she registered for and hosts is two rows, one event in the band.
    const events = page.getByRole("region", { name: copy.detail.eventsTitle, exact: false });
    await expect
      .element(events.getByRole("link", { name: "PauseAI Manchester Social" }).first())
      .toHaveAttribute("href", "/staff/outreach/events/evt-fixture-manchester-social");
    // When she registered or became host, her part in it, which event, and when it is.
    const eventRows = () =>
      [...events.element().querySelectorAll("tbody tr")].map((tr) =>
        [...(tr as HTMLTableRowElement).cells].map((td) => td.textContent),
      );
    expect(eventRows()).toEqual([
      ["20 Sept 2026", copy.detail.registered, "PauseAI Manchester Social", "1 Oct 2026"],
      ["10 Aug 2026", copy.detail.host, "PauseAI Manchester Social", "1 Oct 2026"],
    ]);
    const letters = page.getByRole("region", { name: copy.detail.lettersTitle });
    await expect
      .element(letters.getByRole("link", { name: "Polly Placeholder" }))
      .toHaveAttribute("href", "/staff/politicians/people/1");
    await expect
      .element(letters.getByRole("link", { name: staffVocabulary.letterAndReplies(1) }))
      .toHaveAttribute("href", "/staff/supporters/campaigns/letters/12");
    // So does the same letter in the history.
    expect(document.querySelector('a[href="/staff/supporters/campaigns/letters/99"]')).not.toBeNull();
    // Beside the facts, whether we'd contact her on each list: by email, and by the phone she gave Luma, which
    // she unsubscribed in Luma, under Updates + Luma. Then Luma's own messages, which that took her address off too.
    const subscriptions = page.getByRole("region", { name: copy.detail.listsTitle });
    await expect
      .element(
        subscriptions.getByText(
          copy.detail.permissions.reasons.unsubscribed("12 Oct 2026", copy.detail.permissions.sources.luma!),
          {
            exact: false,
          },
        ),
      )
      .toHaveLength(2);
    // When we've known her, the year said once, as both days are in it.
    await expect.element(page.getByText("1 Mar – 12 Oct 2026", { exact: true })).toBeVisible();
    // The history, folded until opened: what, linked, with a status only when it isn't approved.
    const history = page.getByRole("list", { name: copy.detail.activityTitle });
    await expect
      .element(history.getByRole("link", { name: "PauseAI Manchester Social" }).first())
      .toHaveAttribute("href", "/staff/outreach/events/evt-fixture-manchester-social");
    expect(history.element().textContent).toContain(`${copy.detail.kinds["luma-hosted"]} PauseAI Manchester Social`);
    expect(history.element().textContent).not.toContain("approved");
    // A letter: the MP links to their page, the campaign to its public page, and the letter's status follows.
    await expect
      .element(history.getByRole("link", { name: "Polly Placeholder" }).first())
      .toHaveAttribute("href", "/staff/politicians/people/1");
    await expect
      .element(history.getByRole("link", { name: exampleCampaigns[0].title }).first())
      .toHaveAttribute("href", `/staff/supporters/campaigns/${exampleCampaigns[0].slug}`);
    expect(history.element().textContent).toContain(
      `${copy.detail.kinds.letter} Polly Placeholder ${copy.detail.about} ${exampleCampaigns[0].title} · ${lettersCopy.letters.status.sent}`,
    );

    await expect.element(history.getByText(supportersCopy.optOutLists.events.email, { exact: false })).toBeVisible();
    await expect.element(history.getByText(copy.detail.kinds["luma-contact"], { exact: false })).toBeVisible();

    // A letter for a campaign nobody runs any more, with no page to link: its name and status as stored.
    await first.rerender(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          activity: [
            {
              source: "email-your-mp",
              at: new Date("2026-10-05T09:00:00Z"),
              kind: "letter",
              title: "old-campaign",
              campaignTitle: "Old campaign, from pauseai.info",
              detail: "Gone MP",
              href: null,
              status: "mislaid",
            },
          ],
        }}
      />,
    );
    openHistory();
    const old = page.getByRole("list", { name: copy.detail.activityTitle });
    expect(old.element().textContent).toContain(
      `${copy.detail.kinds.letter} Gone MP ${copy.detail.about} Old campaign, from pauseai.info · mislaid`,
    );
    // Only the campaign's name links, as this one's letter can't be found; its status stays plain.
    expect(
      old
        .getByRole("link")
        .all()
        .map((link) => link.element().getAttribute("href")),
    ).toEqual(["/staff/supporters/campaigns/old-campaign"]);

    // The same postcode, typed differently by two sources.
    await first.unmount();
    const { unmount } = await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          summary: exampleSupporter,
          contacts: [
            {
              source: "email-your-mp",
              at: new Date("2026-10-05T09:00:00Z"),
              phone: null,
              postcode: "m11ae",
              addressFirstLine: null,
              latitude: null,
              longitude: null,
              city: null,
            },
            {
              source: "luma",
              at: new Date("2026-09-20T10:00:00Z"),
              phone: null,
              postcode: "M1  1AE",
              addressFirstLine: null,
              latitude: null,
              longitude: null,
              city: null,
            },
          ],
        }}
      />,
    );
    // Everything we hold has each as its source gave it, oldest first, in the usual form.
    openHistory();
    const postcodes = [...document.getElementById("everything")!.closest("details")!.querySelectorAll("tbody tr")]
      .map((tr) => [...(tr as HTMLTableRowElement).cells].map((td) => td.textContent))
      .filter(([, what]) => what === copy.detail.postcode);
    expect(postcodes).toEqual([
      ["20 Sept 2026", copy.detail.postcode, "M1 1AE", copy.sources.luma],
      ["5 Oct 2026", copy.detail.postcode, "M1 1AE", copy.sources["email-your-mp"]],
    ]);
    await unmount();
  });

  it("puts what it's given to erase them at the end of everything we hold", async () => {
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={exampleSupporterDetails}
        erase={<button type="button">Erase</button>}
      />,
    );
    openHistory();
    expect(
      page.getByRole("button", { name: "Erase" }).element().closest("details")!.querySelector("#everything"),
    ).not.toBeNull();
  });

  it("says we can't contact someone we hold no address or number for", async () => {
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          summary: { ...exampleSupporterDetails.summary, emails: [], phones: [] },
          permissions: [],
          luma: [],
        }}
      />,
    );
    await expect.element(page.getByText(supportersCopy.supporters.detail.permissions.none.noAddress)).toBeVisible();
  });

  it("copes with a supporter who has no name, nothing given and no activity, and with unknown statuses, lists and campaigns", async () => {
    const copy = supportersCopy.supporters;
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          mp: null,
          letters: [
            {
              id: 5,
              sentAt: null,
              mpName: "An MP",
              politicianId: 9,
              isTest: false,
              campaign: "gone-campaign",
              campaignTitle: "Gone campaign",
              status: "odd",
              replies: 0,
            },
          ],
          summary: {
            ...exampleSupporter,
            name: null,
            lumaContact: false,
            events: 0,
            letters: 0,
            firstSeenAt: null,
            lastActiveAt: null,
          },
          identities: [{ source: "luma", email: "x@example.com", name: "", seenAt: null }],
          contacts: [],
          activity: [
            {
              source: "luma",
              at: new Date("2026-01-01T00:00:00Z"),
              kind: "luma-registered",
              title: "Thing",
              campaignTitle: null,
              detail: "waitlist",
              href: null,
              status: null,
            },
            {
              source: "luma",
              at: new Date("2026-01-01T00:00:00Z"),
              kind: "luma-registered",
              title: "Other",
              campaignTitle: null,
              detail: "session",
              href: null,
              status: null,
            },
            {
              source: "luma",
              at: new Date("2026-01-01T00:00:00Z"),
              kind: "luma-registered",
              title: "Bare",
              campaignTitle: null,
              detail: null,
              href: null,
              status: null,
            },
            // A stop of every bulk email, as a spam complaint makes.
            {
              source: "postmark-complaint",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "opted-out",
              title: "bulk",
              campaignTitle: null,
              detail: "bulk@example.com",
              href: null,
              status: null,
            },
            // Events by email is Luma's own messages; by text, our texts to a number only Updates + Luma reaches.
            {
              source: "staff",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "opted-out",
              title: "events",
              campaignTitle: null,
              detail: "luma@example.com",
              href: null,
              status: null,
            },
            {
              source: "whatsapp",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "opted-out",
              title: "events",
              campaignTitle: null,
              detail: "+447700900009",
              href: null,
              status: null,
            },
            {
              source: "staff",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "opted-out",
              title: "newsletter",
              campaignTitle: null,
              detail: "x@example.com",
              href: null,
              status: null,
              how: "At a stall",
              recordedBy: "jo@pauseai.uk",
            },
            {
              source: "reply",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "opted-out",
              title: "events",
              campaignTitle: null,
              detail: "x@example.com",
              href: null,
              status: null,
              how: null,
              recordedBy: "sam@pauseai.uk",
              thread: "/staff/supporters/broadcasts/3/7",
            },
            {
              source: "reply",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "opted-out",
              title: "volunteering",
              campaignTitle: null,
              detail: "x@example.com",
              href: null,
              status: null,
              how: null,
              recordedBy: "lee@pauseai.uk",
              thread: null,
            },
            {
              source: "link",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "opted-out",
              title: "newsletter",
              campaignTitle: null,
              detail: "y@example.com",
              href: null,
              status: null,
              thread: "/staff/supporters/broadcasts/3/8",
            },
            {
              source: "x",
              at: new Date("2026-01-02T00:00:00Z"),
              kind: "resubscribed",
              title: "all",
              campaignTitle: null,
              detail: "x@example.com",
              href: null,
              status: null,
            },
            {
              source: "email-your-mp",
              at: new Date("2026-01-03T00:00:00Z"),
              kind: "letter",
              title: "gone-campaign",
              campaignTitle: "Gone campaign",
              detail: "An MP",
              href: null,
              status: "sent",
            },
            {
              source: "email-your-mp",
              at: new Date("2026-01-03T00:00:00Z"),
              kind: "letter",
              title: null,
              campaignTitle: null,
              detail: "No campaign MP",
              href: null,
              status: null,
            },
            {
              source: "email-your-mp",
              at: new Date("2026-01-04T00:00:00Z"),
              kind: "letter-replied",
              title: null,
              campaignTitle: null,
              detail: null,
              href: null,
              status: null,
              letterId: 6,
            },
          ],
          permissions: [],
          luma: [],
        }}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: copy.noName })).toBeVisible();
    // No list has an answer for their address, so the card says we can't, rather than nothing.
    await expect.element(page.getByText(copy.detail.permissions.none.noAnswer)).toBeVisible();
    openHistory();
    await expect.element(page.getByText(copy.sources.luma, { exact: true }).first()).toBeVisible();
    await expect.element(page.getByText("Thing", { exact: false }).first()).toBeVisible();
    await expect.element(page.getByText(copy.detail.statuses.waitlist!, { exact: false }).first()).toBeVisible();
    const history = [...document.querySelectorAll("li")].map((li) => li.textContent ?? "");
    expect(history.find((line) => line.includes("bulk@example.com"))).toContain(
      `${copy.detail.kinds["opted-out"]} ${copy.detail.permissions.recordOptOut.bulk}`,
    );
    expect(history.find((line) => line.includes(copy.detail.kinds.resubscribed))).toContain(
      `${copy.detail.kinds.resubscribed} ${supportersCopy.optOutLists.all.email}`,
    );
    expect(history.find((line) => line.includes("luma@example.com"))).toContain(
      `${copy.detail.kinds["opted-out"]} ${supportersCopy.optOutLists.events.email}`,
    );
    expect(history.find((line) => line.includes("+447700900009"))).toContain(
      `${copy.detail.kinds["opted-out"]} ${copy.filters.lists["updates-luma"]}`,
    );
    // An opt-out staff recorded says who, and how the person told them, or that it was their reply.
    await expect
      .element(page.getByText(copy.detail.toldStaff("jo@pauseai.uk", "At a stall"), { exact: false }))
      .toBeVisible();
    await expect
      .element(page.getByText(copy.detail.fromReply("sam@pauseai.uk").trim(), { exact: false }))
      .toBeVisible();
    // "their reply" links to it, in its thread, where it's kept.
    await expect
      .element(page.getByRole("link", { name: copy.detail.theirReply }))
      .toHaveAttribute("href", "/staff/supporters/broadcasts/3/7");
    await expect
      .element(page.getByText(copy.detail.fromReply("lee@pauseai.uk").trim(), { exact: false }))
      .toBeVisible();
    // One by an email's link: the email it came from.
    await expect
      .element(page.getByRole("link", { name: copy.detail.theEmail }))
      .toHaveAttribute("href", "/staff/supporters/broadcasts/3/8");
    await expect.element(page.getByText("Gone campaign", { exact: false }).first()).toBeVisible();
    // A letter's status, as stored when it's no status we know, beside the link to its page.
    await expect.element(page.getByText("odd", { exact: false }).first()).toBeVisible();
    expect(document.querySelector('a[href="/staff/supporters/campaigns/letters/5"]')?.textContent).toBe(
      staffVocabulary.theLetter,
    );
    // A reply, which has no status, links to the letter and its reply too.
    expect(history.find((line) => line.includes(copy.detail.kinds["letter-replied"]))).toContain(
      staffVocabulary.theLetter,
    );
    expect(document.querySelector('a[href="/staff/supporters/campaigns/letters/6"]')?.textContent).toBe(
      staffVocabulary.theLetter,
    );
  });

  it("says where they are and what it's from, and nothing when we don't know", async () => {
    const copy = supportersCopy.supporters;
    const place = (basis: "postcode" | "city" | "event", given: string) => ({
      ...exampleSupporterDetails,
      summary: { ...exampleSupporter, place: { name: "Leicester", basis, given, region: "england" } },
    });
    const { rerender } = await render(
      <SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={place("postcode", "LE1 1AA")} />,
    );
    await expect.element(page.getByText("Leicester, England", { exact: true })).toBeVisible();
    await expect
      .element(page.getByText(copy.detail.placeFrom.postcode("LE1 1AA", "postcode"), { exact: true }))
      .toBeVisible();
    await rerender(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={place("event", "PauseAI Leicester meetup")}
      />,
    );
    await expect
      .element(page.getByText(copy.detail.placeFrom.event("PauseAI Leicester meetup"), { exact: true }))
      .toBeVisible();
    await rerender(<SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={place("city", "Leicester")} />);
    await expect.element(page.getByText(copy.detail.placeFrom.city(), { exact: true })).toBeVisible();
    await rerender(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          summary: { ...exampleSupporter, place: { name: null, basis: "city", given: "x", region: null } },
        }}
      />,
    );
    expect(page.getByText(copy.detail.place, { exact: true }).all()).toHaveLength(0);
  });

  it("puts the place on a map of the UK, a dot on the coast's line, when it's in the UK and we know where", async () => {
    const at = (latitude?: number | null, longitude?: number | null) => ({
      ...exampleSupporterDetails,
      summary: {
        ...exampleSupporter,
        place: { name: "Leeds", basis: "city" as const, given: "Leeds", region: "england", latitude, longitude },
      },
    });
    const map = () => document.querySelector("[class^=_band_] > svg");
    const { rerender } = await render(
      <SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={at(53.8, -1.55)} />,
    );
    expect(map()!.querySelector("path")!.getAttribute("d")).toMatch(/^M/);
    const dot = map()!.querySelector("circle")!;
    // Leeds is in the north of England: below the middle of the map's height, right of its middle.
    expect(Number(dot.getAttribute("cy"))).toBeGreaterThan(50);
    expect(Number(dot.getAttribute("cx"))).toBeGreaterThan(30);
    const box = map()!.getBoundingClientRect();
    expect(box.height).toBeGreaterThan(box.width);
    for (const [latitude, longitude] of [
      [40.7, -74],
      [null, -1.55],
      [53.8, null],
      [undefined, undefined],
    ]) {
      await rerender(<SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={at(latitude, longitude)} />);
      expect(map()).toBeNull();
    }
  });

  it("leaves out of the band what it doesn't know: a nation, an MP's party, how they first came", async () => {
    const copy = supportersCopy.supporters;
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          summary: { ...exampleSupporter, place: { name: "Douglas", basis: "city", given: "Douglas", region: null } },
          mp: { id: 2, name: "Ivy Independent", constituency: "Somewhere", party: "" },
          identities: [],
          activity: [],
        }}
      />,
    );
    await expect.element(page.getByText("Douglas", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Somewhere", { exact: true })).toBeVisible();
    expect(document.body.textContent).not.toContain(copy.detail.firstCame.luma);
  });

  it("says a member first came by joining PauseAI", async () => {
    const copy = supportersCopy.supporters;
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          identities: [
            { source: "civicrm", email: "jane@example.com", name: "Jane", seenAt: new Date("2026-03-01T10:00:00Z") },
          ],
        }}
      />,
    );
    expect(document.body.textContent).toContain(copy.detail.firstCame.civicrm);
  });

  it("shows their activities in the band, as the list's lozenges, and no Activities when they have none", async () => {
    const copy = supportersCopy.supporters;
    const band = () => document.querySelector("dl")!.textContent!;
    const shown = (summary: typeof exampleSupporter) => (
      <SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={{ ...exampleSupporterDetails, summary }} />
    );
    const { rerender } = await render(shown({ ...exampleSupporter, sources: ["whatsapp-community"] }));
    await expect.element(page.getByText(copy.columns.badges, { exact: true })).toBeVisible();
    expect(band()).toContain(copy.badges.whatsapp);
    expect(band()).toContain(copy.badges.registered);
    await rerender(
      shown({ ...exampleSupporter, member: false, lumaContact: false, events: 0, letters: 0, sources: [] }),
    );
    expect(band()).not.toContain(copy.columns.badges);
  });

  it("says each year when we've known them across two, and one day when it's all they were seen", async () => {
    const known = (first: string, last: string) => (
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          summary: { ...exampleSupporter, firstSeenAt: new Date(first), lastActiveAt: new Date(last) },
        }}
      />
    );
    const { rerender } = await render(known("2025-12-01T12:00:00Z", "2026-01-05T12:00:00Z"));
    await expect.element(page.getByText("1 Dec 2025 – 5 Jan 2026", { exact: true })).toBeVisible();
    await rerender(known("2026-02-14T09:00:00Z", "2026-02-14T17:00:00Z"));
    await expect.element(page.getByText("14 Feb 2026", { exact: true })).toBeVisible();
  });

  it("counts only what there is any of: events, letters, broadcasts sent and notes, or no box at all", async () => {
    const copy = supportersCopy.supporters;
    const nothing = { ...exampleSupporterDetails, activity: [], letters: [] };
    const counts = () =>
      [...(document.querySelector("[class*=counts]")?.children ?? [])].map((count) => count.textContent);
    const { rerender } = await render(<SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={nothing} />);
    expect(counts()).toEqual([]);
    await rerender(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={nothing}
        sentAndNoted={{ broadcasts: 3, notes: 1 }}
      />,
    );
    expect(counts()).toEqual([`3 ${copy.detail.broadcastsCounted(3)}`, `1 ${copy.detail.notesCounted(1)}`]);
  });

  it("says when there are no events or letters", async () => {
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{ ...exampleSupporterDetails, activity: [], letters: [] }}
      />,
    );
    await expect.element(page.getByText(supportersCopy.supporters.detail.noEvents)).toBeVisible();
    await expect.element(page.getByText(supportersCopy.supporters.detail.noLetters)).toBeVisible();
  });

  it("with no history, still opens it, its count 0, to say so", async () => {
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{ ...exampleSupporterDetails, activity: [] }}
      />,
    );
    const title = supportersCopy.supporters.detail.activityTitle;
    const history = page.getByRole("heading", { name: title }).element().closest("details")!;
    expect(history.querySelector("summary")!.textContent).toBe(`${title} 0`);
    history.open = true;
    await expect.element(page.getByText(supportersCopy.supporters.detail.noActivity)).toBeVisible();
  });

  it("holds every value as each source gave it, a kind at a time, oldest first, one with no date before them", async () => {
    const copy = supportersCopy.supporters;
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleSupporterDetails,
          identities: [
            {
              source: "email-your-mp",
              email: "jane@example.com",
              name: "Jane",
              seenAt: new Date("2026-10-05T09:00:00Z"),
            },
            { source: "luma", email: "jane@example.com", name: "", seenAt: new Date("2026-03-01T10:00:00Z") },
            { source: "luma", email: "jane@example.com", name: "", seenAt: null },
            { source: "email-your-mp", email: "old@example.com", name: "", seenAt: null },
          ],
          contacts: [],
          activity: [],
        }}
      />,
    );
    openHistory();
    const held = [...document.getElementById("everything")!.closest("details")!.querySelectorAll("tbody tr")].map(
      (tr) => [...(tr as HTMLTableRowElement).cells].map((td) => td.textContent),
    );
    const letter = copy.sources["email-your-mp"];
    // A name only where a source gave one; every email, each as its source gave it.
    expect(held).toEqual([
      ["5 Oct 2026", copy.detail.held.name, "Jane", letter],
      ["", copy.detail.emails, "jane@example.com", copy.sources.luma],
      ["", copy.detail.emails, "old@example.com", letter],
      ["1 Mar 2026", copy.detail.emails, "jane@example.com", copy.sources.luma],
      ["5 Oct 2026", copy.detail.emails, "jane@example.com", letter],
    ]);
  });
});

describe("SupporterDetails, a march sign-up", () => {
  const copy = supportersCopy.supporters;
  const entry = {
    source: "march-2026-11",
    at: new Date("2026-10-20T10:00:00Z"),
    kind: "form-entry" as const,
    title: "march-2026-11",
    campaignTitle: null,
    detail: "nl",
    href: null,
    status: null,
    luma: [{ eventId: "evt-march", event: "March Against AI Extinction", status: "skipped" as const }],
  };

  it("says the form in the history, the link they came by and what Luma said, where there's either", async () => {
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleMemberDetails,
          activity: [
            entry,
            { ...entry, detail: null },
            { ...entry, detail: null, luma: null, title: "a-new-form" },
            { ...entry, detail: null, luma: undefined, title: null },
            { ...entry, detail: "Flyering", luma: null, title: "paper-signup" },
            { ...entry, detail: "Sign-ups from pauseai.info", luma: null, title: "bulk-upload" },
            {
              ...entry,
              detail: null,
              luma: [
                { eventId: "evt-saturday", event: "PauseCon Saturday", status: "added" },
                { eventId: "evt-sunday", event: "PauseCon Sunday", status: "failed" },
              ],
            },
          ],
        }}
      />,
    );
    openHistory();
    const lines = page
      .getByRole("list", { name: copy.detail.activityTitle })
      .getByRole("listitem")
      .all()
      .map((item) => item.element().textContent!.replace(/^\d+ \w+ \d{4}, \d\d:\d\d/, ""));
    const form = `${copy.detail.kinds["form-entry"]} ${copy.sources["march-2026-11"]}`;
    expect(lines).toEqual([
      `${form} · ${copy.detail.cameFrom("nl")} · ${copy.detail.luma.skipped}`,
      `${form} · ${copy.detail.luma.skipped}`,
      `${copy.detail.kinds["form-entry"]} a-new-form`,
      `${copy.detail.kinds["form-entry"]} `,
      `${copy.detail.kinds["form-entry"]} ${copy.sources["paper-signup"]} · Flyering`,
      `${copy.detail.kinds["form-entry"]} ${copy.sources["bulk-upload"]} · Sign-ups from pauseai.info`,
      `${form} · ${copy.detail.luma.added} · ${copy.detail.luma.failed}`,
    ]);
  });
});

describe("SupporterDetails, which march a sign-up was for", () => {
  const copy = supportersCopy.supporters;
  const newYork = MARCHES["freeze-new-york"];

  it("names the march's city with what Luma said, and no city for an event that's no march or a form that isn't one's", async () => {
    const entry = {
      source: "march-2027-02",
      at: new Date("2026-12-30T10:26:00Z"),
      kind: "form-entry" as const,
      title: "march-2027-02",
      campaignTitle: null,
      detail: null,
      href: null,
      status: null,
      luma: [{ eventId: newYork.lumaEventId, event: "March to Freeze AI: NYC", status: "added" as const }],
    };
    const social = [{ eventId: "evt-pub-social", event: "Pub social", status: "added" as const }];
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleMemberDetails,
          activity: [entry, { ...entry, luma: social }, { ...entry, title: "paper-signup" }],
        }}
      />,
    );
    openHistory();
    const lines = page
      .getByRole("list", { name: copy.detail.activityTitle })
      .getByRole("listitem")
      .all()
      .map((item) => item.element().textContent!.split(" · ").slice(1).join(" · "));
    expect(lines).toEqual([
      copy.detail.lumaFor(copy.detail.luma.added, newYork.city),
      copy.detail.luma.added,
      copy.detail.luma.added,
    ]);
  });
});

describe("SupporterDetails, a member", () => {
  const copy = supportersCopy.supporters;
  const joined = exampleMemberDetails.activity[0];

  it("says their city, whether we'd contact them on each list, and how they joined in the history", async () => {
    await render(<SupporterDetails organisation={PAUSEAI_UK_ORGANISATION} supporter={exampleMemberDetails} />);
    openHistory();
    const held = [...document.getElementById("everything")!.closest("details")!.querySelectorAll("tbody tr")].map(
      (tr) => [...(tr as HTMLTableRowElement).cells].map((td) => td.textContent),
    );
    expect(held).toContainEqual(["10 Jul 2026", copy.detail.city, "Cardiff", copy.sources.civicrm]);
    // Her membership's yes, under PauseAI UK Updates.
    await expect
      .element(
        page.getByText(copy.detail.permissions.reasons.member("10 Nov 2026"), {
          exact: false,
        }),
      )
      .toHaveLength(1);
    const history = page.getByRole("list", { name: copy.detail.activityTitle });
    // CiviCRM gives the day they joined, with no time.
    expect(history.element().textContent).toContain(
      `10 Jul 2026${copy.detail.kinds["member-joined"]} ${copy.detail.intents.volunteer}`,
    );
  });

  it("words a join with less to say, and their leaving to the minute", async () => {
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleMemberDetails,
          activity: [
            { ...joined, title: "none" },
            { ...joined, title: null },
            { ...joined, kind: "member-left", title: null },
          ],
        }}
      />,
    );
    openHistory();
    const history = page.getByRole("list", { name: copy.detail.activityTitle });
    const lines = history
      .getByRole("listitem")
      .all()
      .map((item) => item.element().textContent);
    expect(lines).toEqual([
      `10 Jul 2026${copy.detail.kinds["member-joined"]} `,
      `10 Jul 2026${copy.detail.kinds["member-joined"]} `,
      `10 Jul 2026, 01:00${copy.detail.kinds["member-left"]} `,
    ]);
  });
});

describe("SupporterDetails, a WhatsApp member", () => {
  const copy = supportersCopy.supporters;

  it("holds no email for them, and says the group they're in, linked to its upload", async () => {
    await render(
      <SupporterDetails
        organisation={PAUSEAI_UK_ORGANISATION}
        supporter={{
          ...exampleMemberDetails,
          identities: [
            { source: "whatsapp-community", email: null, name: "Jane 🌻", seenAt: new Date("2026-11-16T10:00:00Z") },
          ],
          contacts: [],
          activity: [
            {
              source: "whatsapp-community",
              at: new Date("2026-11-16T10:00:00Z"),
              kind: "whatsapp-joined",
              title: "whatsapp-community",
              campaignTitle: null,
              detail: "Oxford",
              href: "/staff/supporters/import-sign-ups/previous/2",
              status: null,
            },
          ],
        }}
      />,
    );
    openHistory();
    await expect
      .element(page.getByRole("link", { name: "Oxford" }))
      .toHaveAttribute("href", "/staff/supporters/import-sign-ups/previous/2");
    expect(page.getByRole("listitem").all().at(-1)!.element().textContent).toContain(
      `${copy.detail.kinds["whatsapp-joined"]} Oxford`,
    );
    const held = [...document.getElementById("everything")!.closest("details")!.querySelectorAll("tbody tr")].map(
      (tr) => (tr as HTMLTableRowElement).cells[1].textContent,
    );
    expect(held).toEqual([copy.detail.held.name]);
  });

  it("has no card of events or letters at an organisation without them, and writes a number and a postal code its country's way", async () => {
    const alliance = WITHOUT_EVENTS;
    const copy = supportersCopy.supporters;
    const [contact] = exampleSupporterDetails.contacts;
    await render(
      <SupporterDetails
        organisation={alliance}
        supporter={{
          ...exampleSupporterDetails,
          contacts: [{ ...contact, phone: "+14155550100", postcode: "94103" }],
        }}
      />,
    );
    await expect.element(page.getByRole("heading", { level: 1, name: "Jane Example" })).toBeVisible();
    expect(page.getByRole("heading", { name: copy.detail.eventsTitle }).query()).toBeNull();
    expect(page.getByRole("heading", { name: copy.detail.lettersTitle }).query()).toBeNull();
    await expect.element(page.getByRole("heading", { name: copy.detail.listsTitle })).toBeVisible();
    openHistory();
    const held = [...document.getElementById("everything")!.closest("details")!.querySelectorAll("tbody tr")].map(
      (tr) => [...(tr as HTMLTableRowElement).cells].slice(1, 3).map((td) => td.textContent),
    );
    expect(held).toContainEqual([copy.detail.postcode, "94103"]);
    expect(held.find(([what]) => what === copy.detail.phone)![1]).toContain("(415) 555-0100");
  });
});
