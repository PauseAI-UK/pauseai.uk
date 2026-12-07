import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { Page } from "@playwright/test";
import { addPauseCon, PAUSECON, pauseConOnLuma, type LumaPlace, type PauseConDay } from "./conference-steps";
import { logIn, staffEmail } from "./login-steps";
import { importFromLuma } from "./supporter-steps";
import { openBubble, press } from "./settle";
import { BASE, expect, frame, madeUpAddress, story, test } from "./fixtures";
import type { Section } from "./report/frames";
import { conferencesCopy } from "@/app/(staff)/staff/_components/conferences/copy";
import { emailCopy } from "@/app/(staff)/staff/_components/email/copy";
import { eventsCopy } from "@/app/(staff)/staff/_components/events/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

export const section: Section = { name: "Conferences", part: "Staff pages", order: 122 };

// Conferences: a named group of our Luma events that people sign up for
// together. Staff make one from events on Luma, change it, watch it, and
// write to everyone going to any of its events.

const copy = conferencesCopy.conferences;
const form = conferencesCopy.conferenceForm;
const view = conferencesCopy.conference;

/** The nights PauseCon offers beds for, as the form names them. */
const NIGHTS = [
  "Friday 26 February",
  "Saturday 27 February",
  "Sunday 28 February",
  "Monday 1 March",
  "Tuesday 2 March",
];

/** The tick box of a PauseCon event, in the form, by its name. */
const eventBox = (page: Page, event: { name: string }) => page.getByRole("checkbox", { name: new RegExp(event.name) });

/** A row of the conference's events, by the event's name. */
const eventRow = (page: Page, event: { name: string }) => page.getByRole("row").filter({ hasText: event.name });

/** Made-up people's places on Luma at PauseCon: each a day, a person by number, and whether their place waits for approval. */
function placesOf(guests: [day: PauseConDay, person: number, pending?: boolean][]): LumaPlace[] {
  return guests.map(([day, n, pending]) => ({
    day,
    name: `Guest ${n}`,
    email: madeUpAddress(`Guest ${n}`, 0),
    pending,
  }));
}

test("Staff set up a conference", async ({ page, request, flowDatabase }) => {
  story(
    "PauseCon UK 2027 is five events on Luma, over four days. Luma has nothing that joins them. Staff open Conferences, in the sidebar under Events, which has none yet.",
  );
  await importFromLuma(
    request,
    flowDatabase,
    pauseConOnLuma(
      placesOf([
        ["saturday", 1],
        ["saturday", 2],
        ["saturday", 3],
        ["sunday", 1],
        ["sunday", 2],
        ["panel", 1],
        ["panel", 2, true],
        ["panel", 4, true],
        ["monday", 3],
        ["lobby", 1],
        ["lobby", 5],
      ]),
    ),
  );
  await logIn(page, flowDatabase);
  await page.goto(`${BASE}/staff/outreach/conferences`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.title);
  await expect(page.getByText(copy.none)).toBeVisible();
  await frame(page, "Conferences, with none yet");

  story(
    "New conference asks for its name. The identifier, which goes in its web addresses and can't change later, is suggested from the name. Under that are our events still to come on Luma, to tick.",
  );
  await page.getByRole("link", { name: form.newTitle }).click();
  await expect(page).toHaveURL(`${BASE}/staff/outreach/conferences/new`);
  await page.getByLabel(form.name).fill("PauseCon UK 2027");
  await expect(page.getByRole("textbox", { name: staffVocabulary.publicUrl })).toHaveValue("pausecon-uk-2027");
  await expect(page.getByText(form.nightsNeedEvents)).toBeVisible();
  await frame(page, "The new conference, named");

  story(
    "Staff tick PauseCon's five events. The form then offers the nights people could ask for a bed: from the night before the first event to the night of the last. They tick all five.",
  );
  for (const event of Object.values(PAUSECON)) await eventBox(page, event).check();
  for (const night of NIGHTS) await page.getByRole("checkbox", { name: night }).check();
  await frame(page, "The new conference, with its events and nights");

  story(
    "Saved, the conference has a page of its own. It lists the five events, each leading to its own page, with how many people are going and how many are waiting for approval. The panel is the only one that requires approval.",
  );
  await press(page.getByRole("button", { name: form.save }));
  await expect(page).toHaveURL(new RegExp(`^${BASE}/staff/outreach/conferences/\\d+$`));
  const staffPage = new URL(page.url()).pathname;
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("PauseCon UK 2027");
  await expect(eventRow(page, PAUSECON.saturday).getByRole("cell").nth(4)).toHaveText("3");
  await expect(eventRow(page, PAUSECON.panel).getByRole("cell").nth(4)).toHaveText("1");
  await expect(eventRow(page, PAUSECON.panel).getByRole("cell").nth(5)).toHaveText("2");
  await expect(eventRow(page, PAUSECON.panel)).toContainText(eventsCopy.events.requireApproval);
  await expect(eventRow(page, PAUSECON.lobby).getByRole("link", { name: PAUSECON.lobby.name })).toHaveAttribute(
    "href",
    `/staff/outreach/events/${PAUSECON.lobby.id}`,
  );
  // This staff member doesn't see supporters, so has no button to email those going.
  await expect(page.getByRole("button", { name: /going/ })).toHaveCount(0);
  await frame(page, "PauseCon UK 2027's page");

  story("Whoever makes a conference starts watching it. Anyone else can press Watch, here at its top right.");
  const watching = await openBubble(page.getByRole("button", { name: emailCopy.watching.name(true, 1) }));
  await expect(watching).toContainText(staffEmail());
  await expect(watching).toContainText(emailCopy.watching.why.created);
  await frame(page, "Who's watching PauseCon UK 2027", { window: true });
  await page.keyboard.press("Escape");

  story(
    "The Conferences page lists it now, under the month it starts in, as the lists of mailings and campaigns are set out. Its row says the days its events span. At its right, as a broadcast's row does, it says how many people have signed up, on Luma or by its form, each person once, and the two waiting for a place, which lead to their review. How many are going to each event is folded away. Its name is the way to its page.",
  );
  await page.goto(`${BASE}/staff/outreach/conferences`);
  const month = page.getByRole("region", { name: "February 2027" });
  const row = month.getByRole("listitem").filter({ hasText: "PauseCon UK 2027" });
  await expect(row).toContainText("27 Feb – 2 Mar 2027");
  await expect(row).toContainText(conferencesCopy.conferences.signedUp(5));
  await expect(row.getByRole("link", { name: `2 ${conferencesCopy.conferences.placesToDecide(2)}` })).toHaveAttribute(
    "href",
    `${staffPage}/review`,
  );
  await expect(row.getByRole("link", { name: "PauseCon UK 2027" })).toHaveAttribute("href", staffPage);
  await frame(page, "Conferences, with PauseCon UK 2027");
});

test("Staff change a conference", async ({ page, request, flowDatabase }) => {
  story(
    "PauseCon UK 2027 is set up, with its five events and five nights. The organisers decide not to offer a bed on the Tuesday night, after the lobby. Staff press Edit on the conference's page.",
  );
  await importFromLuma(request, flowDatabase, pauseConOnLuma());
  await logIn(page, flowDatabase);
  const staffPage = addPauseCon(flowDatabase, staffEmail());
  await page.goto(`${BASE}${staffPage}`);
  await page.getByRole("link", { name: view.edit }).click();
  await expect(page).toHaveURL(`${BASE}${staffPage}/edit`);
  await expect(page.getByText("pausecon-uk-2027", { exact: true })).toBeVisible();
  await expect(eventBox(page, PAUSECON.lobby)).toBeChecked();
  await frame(page, "PauseCon UK 2027, being edited");

  story(
    "The form has the name, events and nights to change. The identifier is shown under the name and can't be changed. They untick Tuesday's night.",
  );
  await page.getByRole("checkbox", { name: "Tuesday 2 March" }).uncheck();
  await frame(page, "Without Tuesday's night");

  story("Saved, the conference's page shows the four nights left.");
  await press(page.getByRole("button", { name: form.save }));
  await expect(page).toHaveURL(`${BASE}${staffPage}`);
  await expect(page.getByRole("region", { name: view.eventsTitle }).locator("tbody tr")).toHaveCount(5);
  await expect(page.getByText("Fri 26 Feb, Sat 27 Feb, Sun 28 Feb, Mon 1 Mar", { exact: true })).toBeVisible();
  await frame(page, "PauseCon UK 2027, changed");

  story(
    "Someone then starts a second conference, and types the identifier PauseCon UK 2027 already has. The form refuses it, and keeps what they typed.",
  );
  await page.goto(`${BASE}/staff/outreach/conferences/new`);
  await page.getByLabel(form.name).fill("PauseCon UK 2027 lobby day");
  await page.getByRole("textbox", { name: staffVocabulary.publicUrl }).fill("pausecon-uk-2027");
  await press(page.getByRole("button", { name: form.save }));
  await expect(page.getByText(form.refusals["slug-taken"])).toBeVisible();
  await expect(page.getByLabel(form.name)).toHaveValue("PauseCon UK 2027 lobby day");
  await frame(page, "Refused, as the identifier is taken");
});

test("Writing to everyone going", async ({ page, request, flowDatabase }) => {
  story(
    "People have registered on Luma for PauseCon's days, some for several. Staff who see supporters have a button over the list of people signed up, which counts everyone going to any of the conference's events, once each. Someone still waiting for approval isn't counted.",
  );
  // The fixture's people, who have supporters: the import links each guest to theirs.
  const jane = { name: "Jane Fixture", email: "jane.fixture@example.com", user: "usr-fixture-1" };
  const sam = { name: "Sam Fixture", email: "sam.fixture@example.com", user: "usr-fixture-2" };
  const alex = { name: "Alex Fixture", email: "alex.fixture@example.com", user: "usr-fixture-3" };
  const dee = { name: "Dee Clined", email: "declined.fixture@example.com", user: "usr-fixture-4" };
  const pat = { name: "Pat Fixture", email: "pat.fixture@example.com", user: "usr-fixture-5" };
  const places: LumaPlace[] = [
    { day: "saturday", ...jane },
    { day: "saturday", ...sam },
    { day: "saturday", ...alex },
    { day: "sunday", ...jane },
    { day: "sunday", ...sam },
    { day: "panel", ...jane },
    { day: "panel", ...dee, pending: true },
    { day: "monday", ...alex },
    { day: "lobby", ...jane },
    { day: "lobby", ...pat },
  ];
  await importFromLuma(request, flowDatabase, pauseConOnLuma(places));
  await logIn(page, flowDatabase, ["supporters"]);
  await page.goto(`${BASE}${addPauseCon(flowDatabase, staffEmail())}`);
  const signups = page.getByRole("region", { name: view.signups.title });
  const button = signups.getByRole("button", { name: broadcastsCopy.broadcastPages.emailGoing(4) });
  await expect(button).toBeVisible();
  await frame(page, "PauseCon UK 2027's page, with the button to email those going");

  story(
    "The button starts an event message to them: an email about the conference, which goes to them whatever lists they're on. It opens to be written.",
  );
  await press(button);
  await expect(page).toHaveURL(/\/staff\/supporters\/broadcasts\/\d+$/);
  await expect(page.getByText(/4 people going to the events will be emailed\./)).toBeVisible();
  await frame(page, "The new event message to everyone going to PauseCon");
});
