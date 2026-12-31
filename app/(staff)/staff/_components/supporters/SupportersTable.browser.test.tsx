import { staffHref } from "@/lib/staff-links";
import { SUPPORTER_BADGES } from "@/lib/supporters/supporters";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { WITHOUT_EVENTS } from "@/tests/organisations";
import { describe, expect, it } from "vitest";
import { FORMS } from "@/lib/supporters/forms";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import { registrationStatus, type SupporterRow } from "@/lib/supporters/supporters";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { subscriptionWords } from "./SubscriptionBadges";
import { supporterBadgeWords } from "./SupporterBadges";
import { supporterWords } from "./SupporterFilters";
import SupportersTable, { supporterColumns, supporterContact } from "./SupportersTable";
import { exampleBlockedPermissions, exampleSupporterRows } from "./SupportersTable.examples";
import { supportersSearch } from "@/lib/supporters/list-search";
import { downloads } from "@/tests/browser/staff";
import { supportersCopy } from "./copy";
import { politiciansCopy } from "@/lib/politicians/copy";

describe("SupportersTable", () => {
  it("lists each supporter with a link to their page, their newest email and phone, badges and dates, and pages", async () => {
    const copy = supportersCopy.supporters;
    const search = supportersSearch({ q: "j", page: "2" });
    await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search}
        page={{
          supporters: exampleSupporterRows,
          total: 120,
          pages: 3,
        }}
      />,
    );
    await expect.element(page.getByText(copy.total(120))).toBeVisible();
    // No email or phone column without the Subscriptions filter.
    expect(page.getByText(copy.columns.email, { exact: true }).all()).toHaveLength(0);
    expect(await downloads()).toEqual([
      `${staffHref.supportersDownload}?q=j&format=csv`,
      `${staffHref.supportersDownload}?q=j&format=json`,
      `${staffHref.supportersDownload}?q=j&format=vcf`,
    ]);
    await userEvent.keyboard("{Escape}");
    await expect
      .element(page.getByRole("link", { name: "Jane Example" }))
      .toHaveAttribute("href", staffHref.supporter(7));
    await expect.element(page.getByRole("link", { name: copy.noName })).toHaveAttribute("href", staffHref.supporter(8));
    await expect.element(page.getByRole("cell", { name: "1 Mar 2026" }).first()).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.previous }))
      .toHaveAttribute("href", `${staffHref.supporters}?q=j`);
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", `${staffHref.supporters}?q=j&page=3`);
  });

  it("says where each is, faint when it's only from an event", async () => {
    const [jane, sam] = exampleSupporterRows;
    await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={supportersSearch({})}
        page={{
          supporters: [
            { ...jane, place: { name: "Leeds", basis: "postcode", given: "LS1", region: "england" } },
            { ...sam, place: { name: "Oxford", basis: "event", given: "AI risk talk", region: null } },
          ],
          total: 2,
          pages: 1,
        }}
      />,
    );
    await expect.element(page.getByRole("cell", { name: "Leeds" })).toBeVisible();
    expect(page.getByText("Oxford").element().className).toMatch(/muted/);
  });

  it("adds each one's MP while the MP filter finds some, the constituency on hovering it and in a download", async () => {
    const copy = supportersCopy.supporters;
    const [jane, sam] = exampleSupporterRows;
    const rows = [
      { ...jane, mp: { name: "Mo Example", constituency: "Manchester Central" } },
      { ...sam, mp: null },
    ];
    const search = supportersSearch({ mp: "any" });
    await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search}
        page={{ supporters: rows, total: 2, pages: 1 }}
      />,
    );
    await expect.element(page.getByText(copy.columns.mp, { exact: true })).toBeVisible();
    await expect
      .element(page.getByText("Mo Example", { exact: true }))
      .toHaveAccessibleDescription("Manchester Central");
    const column = supporterColumns(search, PAUSEAI_UK_ORGANISATION).find((c) => c.key === "mp")!;
    expect(column.text!(rows[0])).toBe(staffVocabulary.mpChoice("Mo Example", "Manchester Central"));
    expect(column.text!(rows[1])).toBe("");
    // Leaving those with an MP out, there's none to say.
    expect(supporterColumns(supportersSearch({ mp: "!any" }), PAUSEAI_UK_ORGANISATION).map((c) => c.key)).not.toContain(
      "mp",
    );
  });

  it("adds how each stands at the events the Event filter finds, named when several, and when each wrote in its campaign", async () => {
    const copy = supportersCopy.supporters;
    const [jane, sam] = exampleSupporterRows;
    const rows = [
      {
        ...jane,
        registrations: [
          { event: "Leeds meetup", status: "approved" },
          { event: "Oxford talk", status: "waitlist" },
        ],
        wroteAt: new Date("2026-10-03T09:00:00Z"),
      },
      sam,
    ];
    const search = supportersSearch({ event: ["evt-1", "evt-2", "!evt-3"], campaign: "support-sobel-bill" });
    await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search}
        page={{ supporters: rows, total: 2, pages: 1 }}
      />,
    );
    await expect.element(page.getByText(copy.columns.registrations, { exact: true })).toBeVisible();
    await expect.element(page.getByText("Oxford talk:")).toBeVisible();
    await expect
      .element(page.getByRole("listitem").filter({ hasText: "Oxford talk:" }))
      .toHaveTextContent(`Oxford talk: ${registrationStatus("waitlist")}`);
    await expect.element(page.getByText(copy.columns.wrote, { exact: true })).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "3 Oct 2026" })).toBeVisible();
    // A download has them too.
    const text = (columns: ReturnType<typeof supporterColumns>, key: string, row: (typeof rows)[number]) =>
      columns.find((c) => c.key === key)!.text!(row);
    const columns = supporterColumns(search, PAUSEAI_UK_ORGANISATION);
    expect(text(columns, "registrations", rows[0])).toBe(
      `Leeds meetup: ${copy.detail.registered}; Oxford talk: ${registrationStatus("waitlist")}`,
    );
    expect(text(columns, "registrations", rows[1])).toBe("");
    expect(text(columns, "wrote", rows[0])).toEqual(new Date("2026-10-03T09:00:00Z"));
    expect(text(columns, "wrote", rows[1])).toBeNull();
    // With one event, its status alone.
    expect(
      text(supporterColumns(supportersSearch({ event: "evt-1" }), PAUSEAI_UK_ORGANISATION), "registrations", rows[0]),
    ).toBe(`${copy.detail.registered}; ${registrationStatus("waitlist")}`);
    // Neither filter, only an event left out, or those who didn't write: neither column.
    for (const params of [{}, { event: "!evt-1" }, { campaign: "support-sobel-bill", wrote: "no" }]) {
      const keys = supporterColumns(supportersSearch(params), PAUSEAI_UK_ORGANISATION).map((c) => c.key);
      expect(keys).not.toContain("registrations");
      expect(keys).not.toContain("wrote");
    }
    // The Nation filter leaving one out, or finding two, adds their nation after where they are; one found fixes it.
    for (const nation of [["!scotland"], ["wales", "scotland"]]) {
      const keys = supporterColumns(supportersSearch({ nation }), PAUSEAI_UK_ORGANISATION).map((c) => c.key);
      expect(keys.indexOf("nation")).toBe(keys.indexOf("place") + 1);
    }
    expect(
      supporterColumns(supportersSearch({ nation: "wales" }), PAUSEAI_UK_ORGANISATION).map((c) => c.key),
    ).not.toContain("nation");
    const nation = supporterColumns(supportersSearch({ nation: "!scotland" }), PAUSEAI_UK_ORGANISATION).find(
      (c) => c.key === "nation",
    )!;
    const cardiff = {
      ...rows[0],
      place: { name: "Cardiff", basis: "city" as const, given: "Cardiff", region: "wales" },
    };
    expect(nation.text!(cardiff)).toBe(politiciansCopy.countries.wales);
    expect(nation.cell(cardiff)).toBe(politiciansCopy.countries.wales);
    expect(nation.text!({ ...rows[0], place: null })).toBeNull();
  });

  it("sorts by a heading, reversing when clicked again, and marks the current one", async () => {
    const copy = supportersCopy.supporters;
    await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={supportersSearch({ activity: "letter", sort: "events", dir: "desc" })}
        page={{ supporters: [exampleSupporterRows[0]], total: 1, pages: 1 }}
      />,
    );
    const events = page.getByRole("link", { name: copy.columns.events });
    await expect.element(events).toHaveAttribute("href", `${staffHref.supporters}?activity=letter&sort=events&dir=asc`);
    expect(events.element().closest("th")!.getAttribute("aria-sort")).toBe("descending");
    await expect
      .element(page.getByRole("link", { name: copy.columns.name }))
      .toHaveAttribute("href", `${staffHref.supporters}?activity=letter&sort=name&dir=asc`);
  });

  it("on the first of one page, has no paging, and says when nobody is found", async () => {
    const { rerender } = await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={supportersSearch({})}
        page={{ supporters: [exampleSupporterRows[0]], total: 1, pages: 1 }}
      />,
    );
    await expect.element(page.getByRole("link", { name: "Jane Example" })).toBeVisible();
    expect(page.getByRole("link", { name: staffVocabulary.paging.next }).all()).toHaveLength(0);
    await rerender(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={supportersSearch({ page: "2" })}
        page={{ supporters: [exampleSupporterRows[0]], total: 101, pages: 3 }}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.previous }))
      .toHaveAttribute("href", staffHref.supporters);
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", `${staffHref.supporters}?page=3`);
    const nobody = { supporters: [], total: 0, pages: 1 };
    await rerender(
      <SupportersTable organisation={PAUSEAI_UK_ORGANISATION} search={supportersSearch({})} page={nobody} />,
    );
    await expect.element(page.getByRole("table").getByText(supportersCopy.supporters.none)).toBeVisible();
    await expect.element(page.getByText(supportersCopy.supporters.total(0))).toBeVisible();
    // Nothing is on, so there's nothing to clear.
    const clear = () => page.getByRole("table").getByRole("link", { name: staffVocabulary.resetFilters });
    expect(clear().all()).toHaveLength(0);
    // A search that finds nobody has the way to clear it, in the row.
    await rerender(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={supportersSearch({ q: "nobody", sort: "name" })}
        page={nobody}
      />,
    );
    await expect.element(clear()).toHaveAttribute("href", staffHref.supporters);
    // Not while choosing who a broadcast goes to, which the filters are for.
    await rerender(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={supportersSearch({ q: "nobody", broadcast: "5" })}
        page={nobody}
      />,
    );
    expect(clear().all()).toHaveLength(0);
  });
});

describe("the supporters list's Email and Phone columns", () => {
  const search = (contact: string[]) => {
    const { filter, ...typed } = supportersSearch({ contact });
    void filter;
    return typed;
  };
  const text = (columns: ReturnType<typeof supporterColumns>, key: string, row: SupporterRow) =>
    columns.find((c) => c.key === key)!.text!(row);

  it("shows neither without the Consent filter, and with it, the addresses and numbers whose answer it finds", async () => {
    expect(supporterColumns(search([]), PAUSEAI_UK_ORGANISATION).map((c) => c.key)).not.toEqual(
      expect.arrayContaining(["email"]),
    );
    expect(
      supporterColumns(search(["!email:newsletter:yes"]), PAUSEAI_UK_ORGANISATION).map((c) => c.key),
    ).not.toContain("email");
    // A value it can't read finds nothing to show.
    expect(supporterColumns(search(["email:nonsense"]), PAUSEAI_UK_ORGANISATION).map((c) => c.key)).not.toContain(
      "email",
    );
    // A topic's any answer, and a reason; each channel's column, of its own.
    const contact = ["email:events", "text:events", "email:newsletter:asked"];
    const columns = supporterColumns(search(contact), PAUSEAI_UK_ORGANISATION);
    const [jane] = exampleSupporterRows;
    expect(text(columns, "email", jane)).toBe("jane@example.com");
    expect(text(columns, "phone", jane)).toBe("+447700900001");
    expect(text(columns, "email", { ...jane, permissions: exampleBlockedPermissions })).toBe("gus@example.com");
    expect(text(columns, "phone", { ...jane, permissions: exampleBlockedPermissions })).toBe("");
    await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search(contact)}
        page={{ supporters: [jane], total: 1, pages: 1 }}
      />,
    );
    await expect.element(page.getByRole("cell", { name: "jane@example.com" })).toBeVisible();
    // A download keeps the number whole; the page shows it without the country code.
    await expect.element(page.getByRole("cell", { name: "07700 900001" })).toBeVisible();
  });

  it("links a number by the way it's a yes by: to WhatsApp for texts, else to ring it", async () => {
    const [, sam] = exampleSupporterRows;
    const [, , text] = sam.permissions;
    const row = (permissions: SupporterRow["permissions"]) => ({ ...sam, permissions });
    const { rerender } = await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search(["text:volunteering", "call:volunteering"])}
        page={{ supporters: [row([text, { ...text, way: "call" }])], total: 1, pages: 1 }}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: "07700 900003" }))
      .toHaveAttribute("href", "https://wa.me/447700900003");
    await rerender(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search(["call:volunteering"])}
        page={{ supporters: [row([{ ...text, way: "call" }])], total: 1, pages: 1 }}
      />,
    );
    await expect.element(page.getByRole("link", { name: "07700 900003" })).toHaveAttribute("href", "tel:+447700900003");
  });
});

describe("the supporters list's Consent reason column", () => {
  const search = (contact: string[]) => supportersSearch({ contact });
  const reasons = supportersCopy.supporters.detail.permissions;
  const column = (contact: string[]) =>
    supporterColumns(search(contact), PAUSEAI_UK_ORGANISATION).find((c) => c.key === "consentReason");

  it("is there only with the Consent filter, finding some rather than leaving them out", () => {
    expect(column([])).toBeUndefined();
    expect(column(["!email:events:no"])).toBeUndefined();
    expect(column(["email:nonsense"])).toBeUndefined();
    expect(column(["email:events"])!.label).toBe(supportersCopy.supporters.columns.consentReason);
    expect(column(["text:events"])).toBeDefined();
  });

  it("says why for each answer the filter finds, an address's before a number's, a line each", async () => {
    const [jane] = exampleSupporterRows;
    const contact = ["email:events", "text:events"];
    const unsubscribed = reasons.reasons.unsubscribed("12 Oct 2026", reasons.sources.luma!);
    // Jane's address and her number, each unsubscribed from Luma's calendar; her yes for our forms isn't there.
    expect(column(contact)!.text!(jane)).toBe(`${unsubscribed}; ${unsubscribed}`);
    expect(column(["email:events"])!.text!(jane)).toBe(unsubscribed);
    // A yes has its reason too.
    expect(column(["email:newsletter:yes"])!.text!(jane)).toBe(FORMS["email-your-mp"].yes("15 Oct 2026"));
    // A blocked address's: what blocked it.
    expect(column(contact)!.text!({ ...jane, permissions: exampleBlockedPermissions })).toBe(
      reasons.blockedBecause.complaint!("5 Oct 2026"),
    );
    // The filter on another topic finds none of hers.
    expect(column(["email:newsletter:unsubscribed"])!.text!(jane)).toBe("");
    await render(
      <SupportersTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search(contact)}
        page={{ supporters: [jane], total: 1, pages: 1 }}
      />,
    );
    await expect
      .element(page.getByText(supportersCopy.supporters.columns.consentReason, { exact: true }))
      .toBeVisible();
    expect(page.getByText(unsubscribed).all()).toHaveLength(2);
  });
});

describe("the supporters list in words: its downloads, cards and filters", () => {
  it("supporters: what they are, what they get, and as cards, with what they have", () => {
    const [jane, sam, gus] = exampleSupporterRows;
    expect(
      supporterBadgeWords({
        ...sam,
        lumaContact: true,
        events: 1,
        letters: 1,
        sources: [...sam.sources, "march-2026-11", "paper-signup", "whatsapp-community"],
      }),
    ).toBe(
      Object.values({
        m: supportersCopy.supporters.badges.member,
        c: supportersCopy.supporters.badges.lumaContact,
        r: supportersCopy.supporters.badges.registered,
        l: supportersCopy.supporters.badges.letter,
        march: supportersCopy.supporters.badges.march,
        paper: supportersCopy.supporters.badges.paper,
        whatsapp: supportersCopy.supporters.badges.whatsapp,
      }).join("; "),
    );
    // His events yes by email is no more than his Updates one, so inc. Luma isn't among them.
    const { lists, ways } = supportersCopy.supporters.filters;
    const { listBy } = supportersCopy.supporters.subscriptions;
    expect(subscriptionWords(sam.permissions, PAUSEAI_UK_ORGANISATION.consent)).toBe(
      `${listBy(lists.updates, [ways.email])}; ${listBy(lists.volunteering, [ways.text])}`,
    );
    expect(subscriptionWords(gus.permissions, PAUSEAI_UK_ORGANISATION.consent)).toBe("");
    const placed = {
      ...jane,
      phone: "+447700900001",
      place: { name: "Leeds", basis: "postcode" as const, given: "LS1", region: "england" },
    };
    // Without the Subscriptions filter, a card has no address or number.
    expect(supporterContact({ contact: [] }, PAUSEAI_UK_ORGANISATION)(placed)).toMatchObject({
      emails: [],
      phones: [],
      address: { locality: "Leeds", country: politiciansCopy.countries.england },
    });
  });

  it("says a supporters search's Near as typed when it wasn't looked up, and each filter by its chip's words", () => {
    const search = supportersSearch({ q: "jo", near: "LS1", activity: "member" });
    expect(
      supporterWords(search, { badges: SUPPORTER_BADGES, events: [], campaigns: [], mps: [] }, PAUSEAI_UK_ORGANISATION),
    ).toEqual([
      `${staffVocabulary.search}: jo`,
      `${supportersCopy.supporters.columns.badges}: ${supportersCopy.supporters.badges.member}`,
      `${supportersCopy.supporters.filters.near}: LS1`,
    ]);
  });
});

describe("the supporters list at an organisation without events, letters to MPs, MPs or broadcasts", () => {
  const alliance = WITHOUT_EVENTS;

  it("has no column for any of them, nor a line of them in a contact card, and writes a number its country's way, a link to ring it, as it sends no texts", async () => {
    const keys = supporterColumns(supportersSearch({}), alliance).map((c) => c.key);
    expect(keys).toEqual(["name", "place", "badges", "subscriptions", "notes", "first", "active"]);
    const [jane] = exampleSupporterRows;
    const { note } = supporterContact({ contact: [] }, alliance)(jane);
    const { note: ukNote } = supporterContact({ contact: [] }, PAUSEAI_UK_ORGANISATION)(jane);
    const counted = [supportersCopy.supporters.columns.events, supportersCopy.supporters.columns.letters];
    expect(ukNote!.filter((line) => counted.some((label) => line.startsWith(`${label}:`)))).toHaveLength(2);
    expect(note!.filter((line) => counted.some((label) => line.startsWith(`${label}:`)))).toEqual([]);
    const [, sam] = exampleSupporterRows;
    const [, , text] = sam.permissions;
    await render(
      <SupportersTable
        organisation={alliance}
        search={supportersSearch({ contact: ["text:volunteering"] })}
        page={{ supporters: [{ ...sam, permissions: [{ ...text, address: "+14155550100" }] }], total: 1, pages: 1 }}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: "(415) 555-0100" }))
      .toHaveAttribute("href", "tel:+14155550100");
  });

  it("offers no filter by an event, a campaign or an MP", () => {
    const words = (organisation: typeof alliance) =>
      supporterWords(
        supportersSearch({ event: "evt-1", campaign: "a-campaign", mp: "any", registered: "7", first: "7" }),
        { badges: SUPPORTER_BADGES, events: [], campaigns: [], mps: [] },
        organisation,
      );
    // The filters it hasn't got say nothing, where PauseAI UK's each have a chip.
    expect(words(alliance)).toHaveLength(1);
    expect(words(PAUSEAI_UK_ORGANISATION)).toHaveLength(5);
  });
});
