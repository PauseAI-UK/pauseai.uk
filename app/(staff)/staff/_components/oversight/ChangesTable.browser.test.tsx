import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { changesSearch } from "@/lib/oversight/list-search";
import ChangesTable from "./ChangesTable";
import { exampleChanges } from "./ChangesTable.examples";
import { downloads } from "@/tests/browser/staff";
import { supportersCopy } from "../supporters/copy";
import { politiciansCopy } from "../politicians/copy";
import { emailCopy } from "@/lib/email/copy";
import { shellCopy } from "../shell/copy";
import { oversightCopy } from "@/lib/oversight/copy";
import { asksCopy } from "@/lib/asks/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

const [pm] = exampleCampaigns;

describe("ChangesTable", () => {
  const log = (changes: typeof exampleChanges) => ({ changes, total: changes.length, pages: 1, pageSize: 100 });

  it("sorts by date, who and what, keeping the filters, and pages and downloads what they find", async () => {
    const search = changesSearch({ actor: ["sync"], sort: "actor", dir: "asc", page: "2", saved: "4" });
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={search}
        log={{ ...log(exampleChanges), pages: 3 }}
        page={2}
      />,
    );
    const copy = oversightCopy.changes;
    const heading = (name: string) =>
      [...document.querySelectorAll("th a")].find((a) => a.textContent!.includes(name))!.getAttribute("href");
    expect(heading(copy.day)).toBe("/staff/admin/audit-log?actor=sync&sort=day&dir=desc&saved=4");
    expect(heading(copy.actor)).toBe("/staff/admin/audit-log?actor=sync&sort=actor&dir=desc&saved=4");
    expect(heading(copy.action)).toBe("/staff/admin/audit-log?actor=sync&sort=action&dir=asc&saved=4");
    expect([...document.querySelectorAll("th a")]).toHaveLength(3);
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/admin/audit-log?actor=sync&sort=actor&dir=asc&saved=4&page=3");
    expect(await downloads()).toContain("/staff/admin/audit-log/download?format=csv&actor=sync&sort=actor&dir=asc");
  });

  it("links an import of sign-ups to its page, with what it imported and held back", async () => {
    const edit = exampleChanges.find((one) => one.action === "edit politician")!;
    const imported = {
      ...edit,
      action: "import sign-ups",
      details: { uploadId: 3, imported: 5, heldBack: 2 },
    } as const;
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={changesSearch({})}
        log={log([imported as unknown as (typeof exampleChanges)[number]])}
        page={1}
      />,
    );
    const cell = page.getByRole("row").nth(1).getByRole("cell").nth(4);
    const copy = oversightCopy.changes;
    expect(cell.element().textContent).toBe(
      `${supportersCopy.signupUpload.uploads.title} · 5 ${copy.counts.imported!(5)} · 2 ${copy.counts.heldBack!(2)}`,
    );
    await expect
      .element(cell.getByRole("link"))
      .toHaveAttribute("href", "/staff/supporters/import-sign-ups/previous/3");
  });

  it("links a decision on a held import to its job's page", async () => {
    const edit = exampleChanges.find((one) => one.action === "edit politician")!;
    const applied = {
      ...edit,
      action: "apply held politician import",
      details: { id: 4, job: "import-senedd" },
    } as const;
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={changesSearch({})}
        log={log([applied as unknown as (typeof exampleChanges)[number]])}
        page={1}
      />,
    );
    const cell = page.getByRole("row").nth(1).getByRole("cell").nth(4);
    await expect.element(cell.getByRole("link")).toHaveAttribute("href", "/staff/admin/scheduled-jobs/senedd");
  });

  it("says whose address was added or removed", async () => {
    const entries = exampleChanges.filter((one) => /politician address/.test(one.action));
    await render(
      <ChangesTable organisation={PAUSEAI_UK_ORGANISATION} search={changesSearch({})} log={log(entries)} page={1} />,
    );
    const details = (n: number) => page.getByRole("row").nth(n).getByRole("cell").nth(4);
    expect(details(1).element().textContent).toBe("Polly Placeholder · polly@example.com");
    expect(details(2).element().textContent).toBe(`${oversightCopy.changes.gone("7")} · polly@example.com`);
  });

  it("names the staff members an entry's fields hold as staff pages name them, and its actor", async () => {
    const edit = exampleChanges.find((one) => one.action === "edit politician")!;
    const owner = {
      ...edit,
      actor: "jo@pauseai.uk",
      action: "set event owner",
      details: { eventId: "evt-1", owner: "sam@pauseai.uk", previous: "jo@pauseai.uk" },
    } as const;
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={changesSearch({})}
        log={log([owner as unknown as (typeof exampleChanges)[number]])}
        page={1}
      />,
    );
    const cells = page.getByRole("row").nth(1).getByRole("cell");
    expect(cells.nth(2).element().innerHTML).toBe("<span>jo<wbr>@pauseai.uk</span>");
    const details = cells.nth(4).element();
    expect([...details.querySelectorAll("wbr")].map((at) => at.parentElement!.textContent)).toEqual([
      "sam@pauseai.uk",
      "jo@pauseai.uk",
    ]);
    // Its event isn't a staff member.
    expect(details.textContent).toContain("evt-1");
  });

  it("says what a staff member deals with, before and after, by the categories' names", async () => {
    const edit = exampleChanges.find((one) => one.action === "edit politician")!;
    const entry = (from: string[], to: string[]) =>
      ({
        ...edit,
        action: "set deals with",
        details: { email: "sam@pauseai.uk", from, to },
      }) as unknown as (typeof exampleChanges)[number];
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={changesSearch({})}
        log={log([entry([], ["politicians/mailings", "outreach/press"]), entry(["press"], [])])}
        page={1}
      />,
    );
    const details = (n: number) => page.getByRole("row").nth(n).getByRole("cell").nth(4).element().textContent;
    const names = shellCopy.nav.parts;
    const none = oversightCopy.changes.noCategories;
    expect(details(1)).toBe(`sam@pauseai.uk · ${none} → ${names["politicians/mailings"]}, ${names["outreach/press"]}`);
    // An entry logged by category, before there were parts, as it was logged.
    expect(details(2)).toBe(`sam@pauseai.uk · press → ${none}`);
  });

  it("leaves a change of nothing out of an entry's fields", async () => {
    const edit = exampleChanges.find((one) => one.action === "edit politician")!;
    const empty = { ...edit, details: { ...edit.details, changed: {} } };
    await render(
      <ChangesTable organisation={PAUSEAI_UK_ORGANISATION} search={changesSearch({})} log={log([empty])} page={1} />,
    );
    const details = page.getByRole("row").nth(1).getByRole("cell").nth(4).element().textContent!;
    expect(details).not.toContain("·  ·");
    expect(details).not.toMatch(/·\s*·/);
  });

  it("lists who changed what, the day in a column of its own, and every field each logged, in words, linked where there's a page", async () => {
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={changesSearch({})}
        log={log(exampleChanges)}
        page={1}
      />,
    );
    const copy = oversightCopy.changes;
    const fields = politiciansCopy.fields;
    const labels = staffVocabulary.logged.labels;
    await expect.element(page.getByText(copy.total(exampleChanges.length))).toBeVisible();
    expect(await downloads()).toEqual([
      "/staff/admin/audit-log/download?format=csv",
      "/staff/admin/audit-log/download?format=json",
    ]);
    const rows = page
      .getByRole("row")
      .all()
      .filter((row) => row.element().querySelector("td"));
    expect(rows[0].element().children[0].textContent).toBe("12 Oct 2026");
    expect(rows.at(-1)!.element().children[0].textContent).toBe("11 Oct 2026");
    expect(rows[0].element().children[1].textContent).toBe("10:59");
    expect(rows[0].element().children[2].textContent).toBe("jo@pauseai.uk");
    const details = rows.map((row) => row.element().children[4].textContent);
    const signed = politiciansCopy.politician.statusSet(asksCopy.statuses.signed);
    const cleared = politiciansCopy.politician.statusCleared;
    const odd = politiciansCopy.politician.statusSet("odd");
    const thread = broadcastsCopy.broadcastPages.threadLink;
    const count = (n: number, key: string) => `${n} ${copy.counts[key]!(n)}`;
    expect(details).toEqual([
      `Polly Placeholder · ${signed.before}${pm.title}${signed.after}, 1 Oct 2026 · ${labels.note} By email`,
      `${copy.gone("99")} · ${cleared.before}controlai-letter${cleared.after}`,
      `Polly Placeholder · ${labels.airtableId} recPolly · ${fields.party} Labour → Independent · ${fields.email} ${staffVocabulary.logged.empty} → polly@example.org`,
      `Polly Placeholder · ${labels.airtableId} recPolly · ${fields.house} ${politiciansCopy.houses.commons} · ${fields.salutation} Ms Placeholder · ${fields.constituency} Ipswich · ${fields.party} Labour`,
      "Old MP",
      `polly@example.org · ${labels.kind} ${emailCopy.emails.kinds.hard}`,
      `polly@example.org · ${labels.note} Fixed in Airtable`,
      "Jane Example",
      copy.gone("4"),
      `${copy.gone("5")} · ${labels.reference} ICO-12 · ${count(1, "lumaUsers")} · ${count(2, "formEntries")} · ${count(2, "letters")} · ${count(0, "members")}`,
      `samuel.whitlock@pauseai.uk · ${labels.to} ${copy.noPermissions}`,
      `samuel.whitlock@pauseai.uk · ${copy.noPermissions} → ${shellCopy.nav.sections.supporters}, ${shellCopy.nav.parts["outreach/press"]}`,
      `samuel.whitlock@pauseai.uk · ${labels.permissions} ${shellCopy.nav.sections.supporters}, retired`,
      `${count(3, "added")} · ${count(40, "removed")} · ${count(2, "changed")}`,
      copy.run("12"),
      `${labels.reason} a test · Ids [1,2] · ${fields.house} atlantis · ${labels.status} ${asksCopy.statuses.signed}`,
      `odd@example.org · ${labels.kind} weird`,
      `Polly Placeholder · ${odd.before}${pm.title}${odd.after}`,
      `2 widgets · ${labels.status} maybe · ${labels.campaign} ${pm.title}`,
      `Old MP · ${fields.house} ${politiciansCopy.houses.commons} → ${politiciansCopy.houses.lords} · ${fields.party} Labour → ${staffVocabulary.logged.empty} · ${staffVocabulary.logged.labels.importantTarget} ${staffVocabulary.logged.off} → ${staffVocabulary.logged.on}`,
      copy.run("13"),
      copy.run("14"),
      copy.run("15"),
      "Polly Placeholder",
      "Jane Example",
      copy.gone("6"),
      ...Array(4).fill(copy.savedFilter("events", "3")),
      "Polly Placeholder · polly@example.com",
      `${copy.gone("7")} · polly@example.com`,
      // Someone in the waiting room, or who replied, by name, else their number as staff pages write it, then Thread →.
      `Priya · ${thread}`,
      `07700 900456 · ${thread}`,
      copy.gone("13"),
      // A mailing, broadcast, ask, campaign, conference, event or account by its name; one gone by its ID.
      "Frontier AI letter · 12 recipients",
      copy.gone("5"),
      "March reminder · Was sending",
      `Jane Smith · ${thread}`,
      `Polly Placeholder · ${staffVocabulary.theLetter}`,
      `jane.smith@example.com · ${thread} · List email · Way reply · How STOP`,
      "Write to the PM",
      "An old ask · Kind letter · Date 2026-01-01",
      // A bed's sign-up by its ID, not as a count.
      "PauseCon · Signup #3 · Decision approved",
      "Leeds meetup",
      "jo@pauseai.uk · 2 sessions",
      `07700 900123 · ${thread} · Emoji 👍`,
      copy.gone("97") + " · Outcome nothing",
      copy.gone("31"),
      "sam@example.org · List bulk · Way complaint · How Spam",
      "Frontier AI letter · Kind letter · Date 2026-01-01",
      "PauseCon · Nights [] · Events []",
      "PauseCon · Guest gst-1 · Event evt-2 · Decision declined",
      "PauseCon · Jane Example · Decision declined",
      "old-con · Signup #5 · Decision approved",
      "Write to the Prime Minister · At 2027-01-05T08:03:00.000Z · Opening I wrote to you before.",
    ]);
    // Every link in an entry, in order.
    const hrefs = (i: number) =>
      [...rows[i].element().children[4].querySelectorAll("a")].map((link) => link.getAttribute("href"));
    expect(
      [32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54].map(hrefs),
    ).toEqual([
      // Priya's a supporter; an answer's Thread → goes to the message it sent.
      ["/staff/supporters/people/9", "/staff/supporters/waiting-room?person=11#message-36"],
      ["/staff/supporters/waiting-room?person=12"],
      [],
      ["/staff/politicians/mailings/4"],
      [],
      ["/staff/supporters/broadcasts/6"],
      ["/staff/supporters/people/3", "/staff/supporters/broadcasts/6/21"],
      ["/staff/politicians/people/7", "/staff/politicians/mailings/4/letters/30"],
      ["/staff/supporters/broadcasts/6/21"],
      ["/staff/supporters/campaigns/pm-letter"],
      [],
      ["/staff/outreach/conferences/2"],
      ["/staff/outreach/events/evt-1"],
      ["/staff/admin/accounts/jo%40pauseai.uk"],
      ["/staff/supporters/broadcasts/6/22"],
      [],
      [],
      [],
      ["/staff/politicians/asks/frontier-ai-letter"],
      ["/staff/outreach/conferences/2"],
      ["/staff/outreach/conferences/2"],
      ["/staff/outreach/conferences/2", "/staff/supporters/people/3"],
      [],
    ]);
    const href = (i: number) => hrefs(i)[0];
    expect([0, 1, 4, 7, 8, 14, 23, 24, 25].map(href)).toEqual([
      "/staff/politicians/people/7",
      undefined,
      undefined,
      "/staff/supporters/people/3",
      "/staff/supporters/people/4",
      undefined,
      "/staff/politicians/people/7",
      "/staff/supporters/people/3",
      undefined,
    ]);
    // An Airtable ID is just text: Airtable is gone.
    expect(rows[2].getByRole("link", { name: "recPolly" }).query()).toBeNull();
  });

  it("opens each entry's details as logged from a button at the right", async () => {
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={changesSearch({})}
        log={log(exampleChanges.slice(4, 5))}
        page={1}
      />,
    );
    const json = page.getByText('"name": "Old MP"', { exact: false });
    await expect.element(json).not.toBeVisible();
    await page.getByRole("button", { name: staffVocabulary.logged.json }).click();
    await expect.element(json).toBeVisible();
    expect(json.element().textContent).toBe(JSON.stringify(exampleChanges[4].details, null, 2));
  });
});

describe("the lists' paging", () => {
  it("leads the audit log through its pages, from the first when none is given", async () => {
    await render(
      <ChangesTable
        organisation={PAUSEAI_UK_ORGANISATION}
        search={changesSearch({})}
        log={{ changes: exampleChanges, total: 250, pages: 3, pageSize: 100 }}
        page={2}
      />,
    );
    await expect
      .element(page.getByRole("link", { name: staffVocabulary.paging.next }))
      .toHaveAttribute("href", "/staff/admin/audit-log?page=3");
  });
});
