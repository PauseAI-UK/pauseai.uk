import { staffHref } from "@/lib/staff-links";
import { partWords } from "@/lib/marked";
import type { APIRequestContext, Page } from "@playwright/test";
import { site } from "@/lib/content/pauseai-uk/site";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { runSql } from "@/scripts/fresh-database.mjs";
import { addStaffAccount, logInAsStaff, STAFF, WITH_SUPPORTERS } from "./login-steps";
import { newestEmail } from "./outbox-steps";
import { ADMIN, sentTo } from "./staff-inboxes";
import { importFromLuma, importLuma, lumaEvent, lumaGuest } from "./supporter-steps";
import { addFilter } from "./list-steps";
import { emailFrame } from "./email-frame";
import { handled, inView, openBubble, openGroup } from "./settle";
import { BASE, expect, frame, story, test } from "./fixtures";
import type { Section } from "./report/frames";
import { addRowsTo, addRowTo } from "./rows";
import { eventsCopy } from "@/app/(staff)/staff/_components/events/copy";
import { eventEmailsCopy } from "@/lib/events/sent-copy";
import { supportersCopy } from "@/app/(staff)/staff/_components/supporters/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { everyStrip } from "./strip-steps";
import { flowId } from "./flow-id";

export const section: Section = { name: "Events and their owners", part: "Staff pages", order: 120 };

// The events page: our Luma events, to come and past, a table each, and
// who on staff owns each. The Luma import gives events their owners by the rules, and
// emails them; one whose owner by the rules has no account has none, an
// error, until someone is chosen for it, who's emailed too; an event's
// Google Doc linked; and, for staff who see supporters, each event's hosts.

const copy = eventsCopy.events;

/** This flow's own staff address: flows run alongside each other, and share the outbox. */
const staffEmail = () => `events-${flowId()}@pauseai.uk`;

async function logIn(page: Page, database: string, permissions: string[] = STAFF) {
  addStaffAccount(database, staffEmail(), permissions);
  return logInAsStaff(page, BASE, staffEmail());
}

test("Event owners", async ({ page, request, flowDatabase }) => {
  story(
    "After the hourly Luma import, every event to come with no owner is given one on staff, by the rules. Joseph has a staff account, and is given every event but the Oxford talk, with an email listing them.",
  );
  // Joseph has an account, so the import gives him every event but Oxford's; Sean, Oxford's by the rules, has none yet.
  addStaffAccount(flowDatabase, "joseph@pauseai.uk");
  await importLuma(request, BASE);
  const josephs = newestEmail((one) => one.To === "joseph@pauseai.uk")!;
  expect(josephs.TextBody).toContain("PauseAI Scotland Meeting");
  expect(josephs.TextBody).not.toContain("AI risk talk");
  await emailFrame(page, josephs, "The email Joseph gets");

  story(
    "The rules give the Oxford talk to Sean, who had no account then, so it has no owner. The events page shows that in red.",
  );
  addStaffAccount(flowDatabase, "sean@pauseai.uk");
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.events}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.title);
  await expect(page.getByRole("link", { name: partWords(copy.intro, "calendar") })).toHaveAttribute(
    "href",
    site.social.luma,
  );
  const talk = page.getByRole("row").filter({ hasText: "AI risk talk" });
  await expect(talk.getByRole("cell").nth(6).getByText(copy.noOwner)).toBeVisible();
  await frame(page, "The events to come");
  story("Sean has an account now. Staff edit the talk, choose Sean as its owner and paste in its Google Doc.");

  await openBubble(talk.getByRole("button", { name: copy.edit }));
  const form = page.getByRole("form", { name: copy.editLabel("AI risk talk") });
  await expect(form.getByRole("button", { name: copy.save })).toBeDisabled();
  await form.getByLabel(copy.owner).selectOption("sean@pauseai.uk");
  await form.getByLabel(copy.docField).fill("https://docs.google.com/document/d/oxford-talk-plan/edit");
  await frame(page, "The Oxford talk, being edited");
  story("Once saved, Sean owns the talk and its doc is linked, so neither is in red. The page says Sean was emailed.");

  await form.getByRole("button", { name: copy.save }).click();
  await expect(form).not.toBeVisible();
  await expect(talk.getByRole("cell").nth(6).getByText("sean@pauseai.uk")).toBeVisible();
  await expect(talk.getByRole("link", { name: copy.doc })).toHaveAttribute(
    "href",
    "https://docs.google.com/document/d/oxford-talk-plan/edit",
  );
  await expect(page.getByRole("status")).toContainText(copy.emailed(["sean@pauseai.uk"], "sean@pauseai.uk"));
  await frame(page, "The Oxford talk, saved");
  story("Sean's email says they own the talk, and who chose them.");

  // Both viewports' flows email Sean: this one's names its own address.
  const seans = newestEmail((one) => one.To === "sean@pauseai.uk" && one.TextBody.includes(staffEmail()))!;
  expect(seans.TextBody).toContain("AI risk talk");
  await emailFrame(page, seans, "The email Sean gets");
});

test("Tagging new events on Luma", async ({ page, request, flowDatabase }) => {
  story(
    "The first import copies the calendar. Then two new events appear on Luma with no tags: one in Oxford, and one in Tunbridge Wells, where no tag fits.",
  );
  await importLuma(request, BASE);
  const unclear = "Kent flyering";

  story(
    "The next import gives the Oxford event its tag on Luma, as its city says which. It doesn't make a new tag for the other, so a strip at the top of Events asks for it to be tagged by hand, and the sidebar counts it.",
  );
  await importFromLuma(request, flowDatabase, [
    lumaEvent("evt-new-oxford", "Pub social in the city", "2026-11-20T18:00:00Z", {
      address: "The Oxford Blue",
      city: "Oxford",
      region: "England",
    }),
    lumaEvent("evt-new-kent", unclear, "2026-11-21T10:00:00Z", {
      address: "Calverley Grounds",
      city: "Tunbridge Wells",
      region: "England",
    }),
  ]);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.events}`);
  const oxford = page.getByRole("row").filter({ hasText: "Pub social in the city" });
  await expect(oxford.getByText("Oxford", { exact: true })).toBeVisible();
  await expect((await everyStrip(page)).filter({ hasText: eventEmailsCopy.untagged.title(unclear) })).toBeVisible();
  await frame(page, "The new events, one tagged, the other to tag");

  story("The admin, on All for events, is asked to look at it, once.");
  const asked = newestEmail((one) => one.Subject === eventEmailsCopy.untagged.title(unclear))!;
  expect(sentTo(asked, ADMIN)).toBe(true);
  await emailFrame(page, asked, "The email asking about the other");
});

test("Past events", async ({ page, request, flowDatabase }) => {
  story(
    "The Past tab lists events that have happened, latest first, a meeting for the calendar's members only among them, marked so. What they lacked, an owner, a doc or a tag, is only said, not in red.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.events}`);
  await page.getByRole("link", { name: copy.tabs.past }).click();
  await expect(page).toHaveURL(`${BASE}${staffHref.events}?when=past`);
  const names = page.locator("tbody tr td:nth-child(2) a");
  await expect(names).toHaveText(["PauseAI London March", "Glasgow street stall", "Members' meeting"]);
  await frame(page, "Past events");

  story("Staff sort them by how many went, most first, then search for Glasgow. They stay on the Past tab.");
  await page.locator("thead th").filter({ hasText: copy.columns.going }).getByRole("link").click();
  await expect(page).toHaveURL(`${BASE}${staffHref.events}?when=past&sort=going&dir=desc`);
  await frame(page, "Past events, by how many went");

  await page.getByRole("searchbox", { name: copy.filters.search }).fill("Glasgow");
  await page.getByRole("searchbox", { name: copy.filters.search }).press("Enter");
  await expect(names).toHaveText(["Glasgow street stall"]);
  await expect(page).toHaveURL(/when=past/);
  await frame(page, "Past events in Glasgow");
});

test("Event hosts", async ({ page, request, flowDatabase }) => {
  story(
    "Staff who see supporters see each event's hosts too, before its owner. The protest at Parliament has three, one with no name on Luma.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}${staffHref.events}`);
  const protest = page.getByRole("row").filter({ hasText: "Protest at Parliament" });
  const hosts = protest.getByRole("cell").nth(5);
  await expect(hosts).toHaveText(`Jane Fixture, Sam Fixture, ${supportersCopy.supporters.noName}`);
  await expect(page.getByRole("row").filter({ hasText: "Leicester" }).getByRole("cell").nth(5)).toHaveText(
    "Alex Fixture",
  );
  await frame(page, "The events, with their hosts");

  story("Searching for a host's name finds the event they host.");
  const search = page.getByRole("searchbox", { name: copy.filters.search });
  await search.fill("Sam Fixture");
  await search.press("Enter");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(protest).toBeVisible();
  await frame(page, "The search for Sam Fixture");

  story(
    "Each host's name links to their supporter page. Jane's lists the protest she hosts, a row apart from her registration for it, and counts each event once.",
  );
  await hosts.getByRole("link", { name: "Jane Fixture" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Jane Fixture" })).toBeVisible();
  const events = page.getByRole("region", { name: supportersCopy.supporters.detail.eventsTitle, exact: false });
  await expect(events.getByRole("row").filter({ hasText: supportersCopy.supporters.detail.host })).toHaveCount(1);
  // The events she registered for, not declined, or hosts, each once.
  const [count] = runSql(
    flowDatabase,
    `SELECT count(DISTINCT event_id) FROM (
       SELECT g.event_id FROM luma_guests g WHERE g.user_id = 'usr-fixture-1' AND g.removed_at IS NULL AND g.approval_status <> 'declined'
       UNION SELECT h.event_id FROM luma_event_hosts h WHERE h.user_id = 'usr-fixture-1') e`,
  );
  const n = Number(count);
  await expect(page.locator("[class*=counts]").first()).toContainText(
    `${n} ${supportersCopy.supporters.detail.eventsCounted(n)}`,
  );
  await frame(page, "Jane Fixture's page");
});

test("An event's page", async ({ page, request, flowDatabase }) => {
  story(
    "The protest asks people who register on Luma three questions of its own. Most events ask none. On the events page, the protest has a Custom questions lozenge beside its name, and the On Luma filter finds the events that have one.",
  );
  await importLuma(request, BASE);
  await logIn(page, flowDatabase, WITH_SUPPORTERS);
  await page.goto(`${BASE}${staffHref.events}`);
  await addFilter(page, copy.filters.mark, copy.customQuestions);
  await expect(page.getByRole("row").filter({ hasText: copy.customQuestions })).toHaveCount(1);
  await expect(page.getByRole("row").filter({ hasText: "Protest at Parliament" })).toContainText(copy.customQuestions);
  await frame(page, "The events with custom questions");

  story(
    "Each event's name leads to a page of its own. It lists everyone registered on Luma, with their status, and the postcode, first line of their address, phone and link they came by where any guest has one.",
  );
  await page
    .getByRole("row")
    .filter({ hasText: "Protest at Parliament" })
    .getByRole("link", { name: "PauseAI London: Protest at Parliament" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "PauseAI London: Protest at Parliament" })).toBeVisible();
  const guests = page.getByRole("region", { name: eventsCopy.event.guests });
  await expect(guests.locator("tbody tr")).toHaveCount(5);
  await expect(guests.locator("thead th")).toHaveText([
    eventsCopy.event.columns.name,
    eventsCopy.event.columns.postcode("postcode"),
    eventsCopy.event.columns.addressFirstLine,
    eventsCopy.event.columns.phone,
    eventsCopy.event.columns.cameFrom,
    eventsCopy.event.columns.status,
    eventsCopy.event.columns.registered,
    eventsCopy.event.columns.changed,
  ]);
  await expect(guests.getByRole("row").filter({ hasText: "Dee Clined" })).toContainText(
    eventsCopy.event.statuses.declined,
  );
  await expect(guests.getByRole("row").filter({ hasText: "Jane Fixture" })).toContainText("1 Example Street");
  await frame(page, "The protest's page");

  story("Its Edit, at the top right as on its row of the events page, changes its owner and Google Doc.");
  await openBubble(page.getByRole("button", { name: eventsCopy.events.edit }));
  await expect(
    page.getByRole("form", { name: eventsCopy.events.editLabel("PauseAI London: Protest at Parliament") }),
  ).toBeVisible();
  await frame(page, "Its Edit, open");
  await page.keyboard.press("Escape");

  story(
    "Folded at the foot of the page are its custom questions. The site keeps the answers to two of them, a postcode and the first line of an address, and says so beside each. A question with nothing beside it is one whose answers stay on Luma.",
  );
  const fold = page.locator("details", {
    has: page.getByRole("heading", { name: eventsCopy.event.questions.title }),
  });
  await fold.locator("summary").click();
  await expect(fold.getByRole("row").filter({ hasText: "What's your postcode?" })).toContainText(
    eventsCopy.event.questions.kept.postcode("postcode"),
  );
  await expect(fold.getByRole("row").filter({ hasText: "First line of your address" })).toContainText(
    eventsCopy.event.questions.kept.addressFirstLine,
  );
  await expect(fold.getByRole("row").filter({ hasText: "Discord handle" }).getByRole("cell").nth(1)).toHaveText("");
  await inView(fold);
  await frame(page, "Its custom questions", { window: true });

  story(
    "The button over the guests counts everyone going, whatever lists they're on, the declined left out. It starts an event message to them, an email about this event, and opens it to write.",
  );
  await guests.getByRole("button", { name: broadcastsCopy.broadcastPages.emailGoing(4) }).click();
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByText(broadcastsCopy.broadcastPages.willGetGoing(4, 2, "email", 1))).toBeVisible();
  await frame(page, "The new event message to those going to the protest");
});

/**
 * A busy calendar, all made up, on the fixed clock's 16 October 2026, alone
 * on Luma, which the import copies: every kind of list by owner and by tag,
 * one owner past the fold, events with no owner and with no tag, a call in
 * both Scotland and Online, one earlier today and yesterday's. Staff have
 * since given most an owner, as they chose, after the import, which gives an
 * event with none an owner by the rules only if that staff member has an
 * account.
 */
async function busyCalendar(request: APIRequestContext, database: string) {
  // Where each is held, as Luma would give it: a venue for some, the city alone for the rest. The breakfast is
  // at an organiser's home, so Luma shows where only to those going.
  const venues: Record<string, string> = {
    "Breakfast with organisers": "12 Example Street",
    "Yesterday's pub social": "The Lamb",
    "Oxford AI risk talk": "The Oxford Blue",
    "Edinburgh flyering": "Princes Street",
    "Bristol street stall": "Broadmead, Bristol",
  };
  const events: [at: string, name: string, city: string | null, owner: string | null, tags: string[]][] = [
    ["2026-10-15T18:00:00Z", "Yesterday's pub social", "London", "joseph", ["London"]],
    ["2026-10-16T09:00:00Z", "Breakfast with organisers", "Bristol", null, ["West of England"]],
    ["2026-10-17T11:00:00Z", "Bristol street stall", "Bristol", "priya", ["West of England"]],
    ["2026-10-20T18:00:00Z", "London monthly pub social", "London", "joseph", ["London"]],
    ["2026-10-21T19:00:00Z", "Introduction to PauseAI UK", null, "annabelle", ["Online"]],
    ["2026-10-22T18:30:00Z", "Oxford AI risk talk", "Oxford", null, ["Oxford"]],
    ["2026-10-24T13:00:00Z", "Edinburgh flyering", "Edinburgh", "maya", ["Scotland"]],
    ["2026-10-27T19:00:00Z", "Scotland organisers' call", null, "maya", ["Online", "Scotland"]],
    ["2026-11-03T18:00:00Z", "Lobby your MP day", "London", "joseph", ["Big events", "London"]],
    ["2026-11-04T19:00:00Z", "New volunteers' welcome", null, "sean", []],
    ["2026-11-07T11:00:00Z", "Leeds first meet-up", "Leeds", null, []],
    ["2026-11-10T18:00:00Z", "Cambridge reading group", "Cambridge", "sean", []],
    ["2026-11-14T13:00:00Z", "London flyering", "London", "joseph", ["London"]],
    ["2026-11-18T18:00:00Z", "London film night", "London", "joseph", ["London"]],
    ["2026-11-21T13:00:00Z", "March on Parliament", "London", "joseph", ["Big events", "London"]],
    ["2026-12-02T18:00:00Z", "London panel with speakers", "London", "joseph", ["Big events", "London"]],
    ["2026-12-09T18:00:00Z", "London winter social", "London", "joseph", ["London"]],
  ];
  // Guests 1 to 30, each event's first few, a different number for each.
  const guests = (i: number) =>
    Array.from({ length: Math.min(30, 2 + ((i * 7) % 29)) }, (_, n) =>
      lumaGuest(
        `evt-busy-${i}`,
        { name: `Guest ${n + 1}`, email: `guest${n + 1}@example.com` },
        "2026-10-01T00:00:00Z",
      ),
    );
  await importFromLuma(
    request,
    database,
    events.map(([at, name, city, , tags], i) =>
      lumaEvent(`evt-busy-${i}`, name, at, city ? { city, ...(venues[name] && { address: venues[name] }) } : null, {
        tags: tags.map((tag) => ({ id: `tag-${tag}`, name: tag })),
        guests: guests(i),
        ...(name === "Breakfast with organisers" && { location_visibility: "guests-only" }),
      }),
    ),
    {},
    { alone: true },
  );
  const owners = ["joseph", "annabelle", "sean", "priya", "maya"];
  for (const owner of owners) addStaffAccount(database, `${owner}@pauseai.uk`);
  addRowsTo(
    database,
    "event_owners",
    ...events.flatMap(([, , , owner], i) =>
      owner ? [{ event_id: `evt-busy-${i}`, owner: `${owner}@pauseai.uk`, assigned_by: "rules" }] : [],
    ),
  );
  addRowTo(database, "event_docs", {
    event_id: "evt-busy-3",
    url: "https://docs.google.com/document/d/made-up-social-plan/edit",
    set_by: "joseph@pauseai.uk",
  });
}

/** The titles of the lists by owner or by tag, each a card's, not the menu's headings. */
const listHeadings = (page: Page) => page.locator("section:not(nav section) h2");

/** Shows what's found as `choice` says, from the Group by chip's menu. */
async function groupBy(page: Page, choice: keyof typeof copy.group.choices) {
  const menu = await openBubble(page.getByRole("button", { name: new RegExp(`^${copy.group.chip}`) }));
  const link = menu.getByRole("link", { name: copy.group.choices[choice], exact: true });
  // The menu opens before the page has hydrated, and a choice pressed then goes nowhere.
  await handled(link);
  await link.click();
}

/** A list by owner or by tag, by its heading's words. */
const eventList = (page: Page, title: string | RegExp) =>
  page.locator("section").filter({ has: page.getByRole("heading", { level: 2, name: title }) });

test("Events by owner", async ({ page, request, flowDatabase }) => {
  story(
    "The calendar is busy, and Future's table is long. Group by owner, a chip after + Filter, lists every event to come under who owns it, with the ones nobody owns first, in red. The breakfast is at an organiser's home, so it's marked as Luma showing where only to those going.",
  );
  await busyCalendar(request, flowDatabase);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.events}`);
  await groupBy(page, "owner");
  await expect(page).toHaveURL(`${BASE}${staffHref.events}?group=owner`);
  await expect(
    page.getByRole("listitem").filter({ hasText: "Breakfast with organisers" }).getByText(copy.locationGuestsOnly),
  ).toBeVisible();
  const noOwner = eventList(page, new RegExp(`^${copy.noOwner}`));
  await expect(noOwner.getByRole("link", { name: "Oxford AI risk talk" })).toBeVisible();
  await expect(listHeadings(page).first()).toContainText(copy.noOwner);
  await expect(page.getByRole("link", { name: copy.tabs.future })).toHaveAttribute("aria-current", "page");
  await frame(page, "Every event to come, by owner");

  story("Joseph has more than five, so the rest fold. Opening them moves only what's under them in that column.");
  const other = eventList(page, /^priya/);
  // Its tile's place on the page, as a click can scroll the window: by the tile, as Joseph's is, so their columns
  // compare.
  const place = () =>
    other.evaluate((list) => {
      const { x, y } = list.getBoundingClientRect();
      return { x, y: y + window.scrollY };
    });
  const before = await place();
  const joseph = eventList(page, /^joseph/);
  const left = (await joseph.boundingBox())!.x;
  await joseph.getByText(copy.lists.more(2)).click();
  await expect(joseph.getByRole("link", { name: "London winter social" })).toBeVisible();
  // A phone has one column, so everything under it moves.
  if (left < before.x) expect(await place()).toEqual(before);
  await frame(page, "Joseph's events, unfolded");

  story("Someone takes the Oxford talk: Edit on its line opens the same bubble as Future's table.");
  await openBubble(
    noOwner.getByRole("listitem").filter({ hasText: "Oxford AI risk talk" }).getByRole("button", { name: copy.edit }),
  );
  const form = page.getByRole("form", { name: copy.editLabel("Oxford AI risk talk") });
  await form.getByLabel(copy.owner).selectOption("sean@pauseai.uk");
  await frame(page, "The Oxford talk, being given to Sean");

  story("Saved, it's under Sean, and no longer under No owner.");
  await form.getByRole("button", { name: copy.save }).click();
  await expect(eventList(page, /^sean/).getByRole("link", { name: "Oxford AI risk talk" })).toBeVisible();
  await expect(noOwner.getByRole("link", { name: "Oxford AI risk talk" })).toHaveCount(0);
  await frame(page, "The Oxford talk, under Sean");
});

test("Events by tag", async ({ page, request, flowDatabase }) => {
  story(
    "By tag lists an event under each of its Luma tags: the places, then Big events, Online, and any with no tag. Those with no owner say so in red.",
  );
  await busyCalendar(request, flowDatabase);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.events}`);
  await groupBy(page, "tag");
  await expect(page).toHaveURL(`${BASE}${staffHref.events}?group=tag`);
  const titles = await listHeadings(page).allTextContents();
  expect(titles.map((title) => title.replace(/\d+$/, ""))).toEqual([
    "London",
    "Oxford",
    "Scotland",
    "West of England",
    "Big events",
    "Online",
    copy.lists.noTag,
  ]);
  await frame(page, "Every event to come, by tag");

  story(
    "The Scotland call is in both lists, saying the same in each: it's online, and Maya owns it. Its Edit in Online's list opens under that line.",
  );
  const call = (title: string) =>
    eventList(page, new RegExp(`^${title}`))
      .getByRole("listitem")
      .filter({ hasText: "Scotland organisers' call" });
  await expect(call("Scotland")).toContainText(copy.online);
  await expect(call("Online")).toContainText(copy.online);
  await openBubble(call("Online").getByRole("button", { name: copy.edit }));
  await expect(call("Online").getByRole("form", { name: copy.editLabel("Scotland organisers' call") })).toBeVisible();
  await frame(page, "The Scotland call's Edit, in Online's list");
  await page.keyboard.press("Escape");

  story("London has more than five, so the rest fold.");
  const london = eventList(page, /^London/);
  await london.getByText(copy.lists.more(2)).click();
  await expect(london.getByRole("link", { name: "London winter social" })).toBeVisible();
  await frame(page, "London's events, unfolded");
});

test("In-person events by owner", async ({ page, request, flowDatabase }) => {
  story(
    "Joseph wants to see who owns each event people travel to. He starts from the lists by owner, which have the same filters as the table.",
  );
  await busyCalendar(request, flowDatabase);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.events}?group=owner`);
  await expect(eventList(page, /^maya/).getByRole("link", { name: "Scotland organisers' call" })).toBeVisible();
  await frame(page, "Every event to come, by owner");

  story("From Except, he leaves out those tagged Online. The calls go, and the lists stay by owner.");
  const tag = (await openBubble(page.getByRole("button", { name: staffVocabulary.filters.except })))
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: new RegExp(`^${copy.filters.tag}$`) }) });
  await openGroup(tag.locator("summary"));
  await tag.getByRole("link", { name: "Online", exact: true }).click();
  await expect(
    page.getByRole("button", { name: staffVocabulary.filters.notChip(copy.filters.tag, "Online") }),
  ).toBeVisible();
  await expect(page).toHaveURL(/group=owner/);
  await expect(page.getByRole("link", { name: "Scotland organisers' call" })).toHaveCount(0);
  await expect(eventList(page, /^maya/).getByRole("link", { name: "Edinburgh flyering" })).toBeVisible();
  await frame(page, "By owner, without online events");

  story("Past keeps both, so he can see who ran the events already held. No owner isn't red there, as it's too late.");
  await page.getByRole("link", { name: copy.tabs.past }).click();
  await expect(eventList(page, /^joseph/).getByRole("link", { name: "Yesterday's pub social" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: staffVocabulary.filters.notChip(copy.filters.tag, "Online") }),
  ).toBeVisible();
  await frame(page, "Past, by owner, without online events");
});

test("An event stays on Future until the end of its day", async ({ page, request, flowDatabase }) => {
  story(
    "It's 1pm in London. The breakfast this morning has begun, but it's still on Future until midnight, in red as nobody owns it.",
  );
  await busyCalendar(request, flowDatabase);
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}${staffHref.events}`);
  const today = page.getByRole("row").filter({ hasText: "Breakfast with organisers" });
  await expect(today.getByRole("cell").nth(6).getByText(copy.noOwner)).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Yesterday's pub social" })).toHaveCount(0);
  await frame(page, "This morning's event, still on Future");

  story("It's in the red list by owner too.");
  await groupBy(page, "owner");
  await expect(
    eventList(page, new RegExp(`^${copy.noOwner}`)).getByRole("link", { name: "Breakfast with organisers" }),
  ).toBeVisible();
  await frame(page, "This morning's event, by owner");

  story("Yesterday's is on Past, and this morning's isn't yet.");
  await page.getByRole("link", { name: copy.tabs.past }).click();
  await expect(page).toHaveURL(`${BASE}${staffHref.events}?when=past&group=owner`);
  await groupBy(page, "table");
  await expect(page).toHaveURL(`${BASE}${staffHref.events}?when=past`);
  await expect(page.getByRole("row").filter({ hasText: "Yesterday's pub social" })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Breakfast with organisers" })).toHaveCount(0);
  await frame(page, "Past, with yesterday's event");
});
