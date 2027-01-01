import { staffHref } from "@/lib/staff-links";
import type { APIRequestContext, Page } from "@playwright/test";
import { waitingRoomJoinCopy } from "@/lib/content/pauseai-uk/whatsapp";
import { waitingRoomCopy } from "@/lib/broadcasts/waiting-room-copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { mailingsCopy } from "@/app/(staff)/staff/_components/mailings/copy";
import { FIXTURE_NOW } from "@/lib/server/fixtures/fixture-env.mjs";
import { sql } from "../build";
import { emailCopy } from "@/lib/email/copy";
import { shellCopy } from "@/app/(staff)/staff/_components/shell/copy";
import { postWhatsAppWebhook } from "../whatsapp-webhooks";
import { emailFrame } from "./email-frame";
import { EVERYTHING, logIn, staffEmail, WITH_SUPPORTERS } from "./login-steps";
import { newestEmail } from "./outbox-steps";
import { ADMIN, sentTo } from "./staff-inboxes";
import { fakeTurnstile } from "./turnstile-steps";
import { newestText, OUR_CHAT, textFrame } from "./whatsapp-steps";
import { BASE, expect, frame, story, test } from "./fixtures";
import { hydrated, inView, openBubble } from "./settle";
import type { Section } from "./report/frames";
import { addRowTo } from "./rows";

export const section: Section = { name: "The WhatsApp waiting room", part: "Public site", order: 45 };

// The WhatsApp waiting room (docs/concepts/broadcasts.md, "The waiting room"):
// asking to join at /whatsapp, then the chat with our number, as
// WhatsApp's webhook brings each message, which the fake Claude checks
// (lib/server/fixtures/fakes/anthropic.ts: a reply of four words or more
// passes, a shorter one or one with a link is held); and the staff page,
// where those held are let in or dismissed, someone let in who writes again
// is answered, and the community's link set.
// Each flow's person has a number of their own, and a flow that needs the
// community's link sets one first, as staff would: without one, joining is
// closed.

const page = waitingRoomCopy.page;
const texts = waitingRoomCopy.texts;

let messages = 0;
/** A message to our number from `number` (digits alone), named `name` in WhatsApp, `minutes` from the clock: before it, so ours, sent at its time, come after. */
async function messageUs(request: APIRequestContext, number: string, name: string, words: string, minutes: number) {
  await postWhatsAppWebhook(request, BASE, {
    object: "whatsapp_business_account",
    entry: [
      {
        id: "fixture-account",
        changes: [
          {
            field: "messages",
            value: {
              messaging_product: "whatsapp",
              metadata: { display_phone_number: "447700900000", phone_number_id: "fixture-phone" },
              contacts: [{ wa_id: number, profile: { name } }],
              messages: [
                {
                  from: number,
                  id: `wamid.waiting-${number}-${++messages}`,
                  timestamp: String(Math.floor(Date.parse(FIXTURE_NOW) / 1000) + minutes * 60),
                  type: "text",
                  text: { body: words },
                },
              ],
            },
          },
        ],
      },
    ],
  });
}

/** The community's link, as a staff member set it a while ago. */
const LINK = "https://chat.whatsapp.com/FixtureInvite";
function linkSet(database: string) {
  addRowTo(database, "waiting_room_links", {
    link: LINK,
    set_by: "jo@pauseai.uk",
    set_at: sql("now() - interval '20 days'"),
  });
}

/** The newest words our number sent `number` (+447…). */
function ourNewest(number: string): string {
  const text = newestText(number);
  if (!text || !("words" in text)) throw new Error(`Nothing of ours went to ${number}`);
  return text.words;
}

/** The waiting room's staff page, on tab `show`. */
async function openWaitingRoom(staffPage: Page, show?: string) {
  await staffPage.goto(`${BASE}${staffHref.waitingRoom}${show ? `?show=${show}` : ""}`);
  await hydrated(staffPage);
}

test("Asking to join on WhatsApp", { tag: "@phone" }, async ({ page: browser, flowDatabase }) => {
  linkSet(flowDatabase);
  story("Someone on the Parents page wants to join our WhatsApp community. The page asks them to pass the spam check.");
  await fakeTurnstile(browser);
  await browser.goto(`${BASE}/whatsapp?utm_source=parents`);
  await hydrated(browser);
  story(
    "Past it, the button opens WhatsApp with a message to our number typed for them, saying they came from Parents.",
  );
  const button = browser.getByRole("link", { name: waitingRoomJoinCopy.button });
  await expect(button).toHaveAttribute("href", /^https:\/\/wa\.me\/447700900000\?text=.*\(parents\)$/);
  await frame(browser, "The button to message us");
});

test("Let in by the check", async ({ page: browser, request, flowDatabase }) => {
  linkSet(flowDatabase);
  story("Jane sends the message the button typed. Our number welcomes her and asks why she's interested.");
  await messageUs(request, "447700900321", "Jane", "Hi PauseAI UK, I'd like to join (parents)", -10);
  await expect.poll(() => newestText("+447700900321")).toBeTruthy();
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900321") }, "Our number's welcome");
  story("She says why, with her postcode. The check reads it as a real person's, so the community's link goes to her.");
  await messageUs(request, "447700900321", "Jane", "I'm a parent worried about AI and my kids. LS6 1AA", -8);
  await expect.poll(() => ourNewest("+447700900321")).toContain(LINK);
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900321") }, "The link to the community");
  story(
    "Staff see her among those let in, her reply on her row, and she's a supporter, why she joined the first note on her page.",
  );
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser, "let-in");
  const jane = browser.getByRole("listitem", { name: "Jane" });
  // Her reply is her row's second line, and in her chat, which comes after it.
  const reply = jane.getByText("I'm a parent worried about AI").first();
  await expect(reply).toBeVisible();
  await frame(browser, "Let in by the check, her reply on her row");
  story("Opening her row shows the whole chat.");
  await reply.click();
  await expect(jane.getByText(page.letInByCheck("").trim(), { exact: false })).toBeVisible();
  await frame(browser, "Her chat");
  story("Nothing of hers waits for staff, but she wrote within the day, so a staff member can follow her up.");
  await jane.getByRole("button", { name: mailingsCopy.answers.followUp }).click();
  const followUp = "Welcome, Jane! PauseAI Leeds meets on the first Tuesday of each month.";
  await jane.getByRole("textbox", { name: mailingsCopy.answers.answerLabel }).fill(followUp);
  await inView(jane.getByRole("button", { name: mailingsCopy.answers.send }));
  await frame(browser, "Following her up");
  await jane.getByRole("button", { name: mailingsCopy.answers.send }).click();
  await expect(jane.getByText(followUp, { exact: true })).toBeVisible();
  await expect.poll(() => ourNewest("+447700900321")).toContain("PauseAI Leeds");
  await frame(browser, "The follow-up, at the end of her chat");
  await jane.getByRole("link", { name: "Jane" }).click();
  await browser.waitForURL(/\/staff\/supporters\/people\/\d+$/);
  await expect(browser.getByText("I'm a parent worried about AI and my kids. LS6 1AA")).toBeVisible();
  await hydrated(browser);
  await frame(browser, "Her supporter page, with why she joined as a note");
});

test("Held, then let in by staff", async ({ page: browser, request, flowDatabase }) => {
  linkSet(flowDatabase);
  story('Alex asks to join, then answers only "hi". The check holds that for a person.');
  await messageUs(request, "447700900322", "Alex", "Hi PauseAI UK, I'd like to join (footer)", -15);
  await messageUs(request, "447700900322", "Alex", "hi", -12);
  story(
    "Alex writes again. The check reads both messages, still holds them, and our number says, once, that someone will check.",
  );
  await messageUs(request, "447700900322", "Alex", "hello?", -5);
  await expect.poll(() => ourNewest("+447700900322")).toBe(texts.checking);
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900322") }, "We'll check");
  story("Staff find Alex held, with why. They know Alex from a meeting, so they let Alex in.");
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser);
  const alex = browser.getByRole("listitem", { name: "Alex" });
  await expect(alex.getByText("It gives no reason for joining.")).toBeVisible();
  await frame(browser, "Held, with why");
  await alex.getByRole("button", { name: page.letIn }).click();
  await expect(browser.getByRole("listitem", { name: "Alex" })).toHaveCount(0);
  story("The link goes to Alex, who's now among those let in, by the staff member.");
  await expect.poll(() => ourNewest("+447700900322")).toContain(LINK);
  await openWaitingRoom(browser, "let-in");
  await expect(browser.getByRole("listitem", { name: "Alex" })).toBeVisible();
  await frame(browser, "Let in by staff");
});

test("Let in over a day later, by a staff member's own WhatsApp", async ({ page: browser, context, flowDatabase }) => {
  linkSet(flowDatabase);
  const robin = addRowTo(flowDatabase, "waiting_room", {
    number: "+447700900329",
    profile_name: "Robin",
    came_from: "footer",
    asked_at: sql("now() - interval '2 days'"),
    state: "held",
    held_why: "It gives no reason for joining.",
  });
  for (const [ours, body] of [
    [false, "Hi PauseAI UK, I'd like to join (footer)"],
    [true, texts.welcome],
    [false, "hi"],
  ] as const) {
    addRowTo(flowDatabase, "waiting_room_messages", {
      person_id: robin.id,
      at: sql("now() - interval '2 days'"),
      ours,
      body,
    });
  }
  story(
    "Robin was held two days ago, and WhatsApp lets our number write only within a day. So in place of Approve is a button to message Robin from the staff member's own WhatsApp.",
  );
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser);
  const row = browser.getByRole("listitem", { name: "Robin" });
  const message = row.getByRole("link", { name: page.message });
  await expect(message).toBeVisible();
  await expect(row.getByRole("button", { name: page.letIn })).toHaveCount(0);
  await frame(browser, "Message from your WhatsApp, in place of Approve");
  await context.route("https://wa.me/**", (route) => route.fulfill({ contentType: "text/html", body: "WhatsApp" }));
  const opens = context.waitForEvent("page");
  await message.click();
  const chat = await opens;
  await chat.waitForURL(/wa\.me\/447700900329\?text=.*FixtureInvite/);
  await chat.close();
  await expect(row).toHaveCount(0);
  story("WhatsApp opens on a chat with Robin, the link typed. Robin's now among those let in, with who messaged them.");
  await openWaitingRoom(browser, "let-in");
  await row.getByText("hi", { exact: true }).first().click();
  await expect(row.getByText("from their own WhatsApp", { exact: false })).toBeVisible();
  await frame(browser, "Let in, and who messaged them");
});

test("A link WhatsApp couldn't deliver", async ({ page: browser, flowDatabase }) => {
  linkSet(flowDatabase);
  const kim = addRowTo(flowDatabase, "waiting_room", {
    number: "+447700900330",
    profile_name: "Kim",
    came_from: "footer",
    asked_at: sql("now() - interval '3 days'"),
    state: "let-in",
    decided_by: "jo@pauseai.uk",
    decided_at: sql("now() - interval '2 days'"),
  });
  for (const [ours, body, ago] of [
    [false, "Hi PauseAI UK, I'd like to join (footer)", "3 days"],
    [true, texts.welcome, "3 days"],
    [false, "I want to help stop the race to superintelligence", "3 days"],
    [true, `${texts.welcome} ${LINK}`, "2 days"],
  ] as const) {
    const message = addRowTo(flowDatabase, "waiting_room_messages", {
      person_id: kim.id,
      at: sql(`now() - interval '${ago}'`),
      ours,
      body,
    });
    if (!ours) continue;
    const send = addRowTo(flowDatabase, "sends", {
      at: sql(`now() - interval '${ago}'`),
      purpose: "waiting-room",
      provider: "whatsapp",
      went_as: "whatsapp",
      from_address: "+447700900000",
      address: kim.number,
      outcome: "sent",
      message_id: `wamid.kim-${message.id}`,
      waiting_room_message_id: message.id,
    });
    if (body.includes(LINK)) {
      addRowTo(flowDatabase, "send_events", {
        send_id: send.id,
        at: sql(`now() - interval '${ago}'`),
        kind: "failed",
        details: { code: 131047, title: "Re-engagement message" },
      });
    }
  }
  story(
    "Staff let Kim in two days after her last message. WhatsApp took the link, then said it couldn't deliver it, as it was over a day since she wrote. Her chat says so, and her row offers a message from the staff member's own WhatsApp.",
  );
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser, "let-in");
  const row = browser.getByRole("listitem", { name: "Kim" });
  await row.getByText("I want to help stop the race", { exact: false }).first().click();
  await expect(row.getByText("Re-engagement message", { exact: false })).toBeVisible();
  await expect(row.getByRole("link", { name: page.message })).toBeVisible();
  await frame(browser, "The link not delivered, and Message from your WhatsApp");
});

test("Asked why, after only a postcode", async ({ page: browser, request, flowDatabase }) => {
  linkSet(flowDatabase);
  story("Becky asks to join, and answers with her postcode and email alone. Our number asks her why she's interested.");
  await messageUs(request, "447700900325", "Becky", "Hi PauseAI UK, I'd like to join (london)", -15);
  await messageUs(request, "447700900325", "Becky", "EN3 5SF becky@example.com", -14);
  await expect.poll(() => ourNewest("+447700900325")).toBe(texts.askWhy);
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900325") }, "Asking her why");
  story("She says why. The check reads all she's said, lets her in, and the community's link goes to her.");
  await messageUs(request, "447700900325", "Becky", "I've taught in London schools for 20 years and AI scares me", -12);
  await expect.poll(() => ourNewest("+447700900325")).toContain(LINK);
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900325") }, "The link to the community");
});

test("Held, asked by staff, then let in by the check", async ({ page: browser, request, flowDatabase }) => {
  linkSet(flowDatabase);
  story('Sam asks to join, then answers only "hi". The check holds it, and staff ask Sam why.');
  await messageUs(request, "447700900326", "Sam", "Hi PauseAI UK, I'd like to join (footer)", -15);
  await messageUs(request, "447700900326", "Sam", "hi", -12);
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser);
  const sam = browser.getByRole("listitem", { name: "Sam" });
  await sam.getByRole("button", { name: mailingsCopy.answers.reply }).click();
  await sam
    .getByRole("textbox", { name: mailingsCopy.answers.answerLabel })
    .fill("Hi Sam! What brings you to PauseAI UK?");
  await sam.getByRole("button", { name: mailingsCopy.answers.send }).click();
  // The answer box closes once the answer is sent; till then its own words would pass for the sent answer's.
  await expect(sam.getByRole("textbox", { name: mailingsCopy.answers.answerLabel })).toHaveCount(0);
  await expect(sam.getByText("What brings you to PauseAI UK?", { exact: false })).toBeVisible();
  story("It's Sam's turn now, so Sam has gone quiet, off those to check, till Sam answers.");
  await openWaitingRoom(browser);
  await expect(browser.getByRole("listitem", { name: "Sam" })).toHaveCount(0);
  await openWaitingRoom(browser, "asked");
  await expect(browser.getByRole("listitem", { name: "Sam" })).toBeVisible();
  await frame(browser, "Gone quiet, waiting on Sam's answer");
  story("Sam answers. The check reads all Sam has said, lets Sam in, and the community's link goes to Sam.");
  await messageUs(request, "447700900326", "Sam", "Sorry! A friend told me about the march and I want to help", 1);
  await expect.poll(() => ourNewest("+447700900326")).toContain(LINK);
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900326") }, "The link to the community");
  await openWaitingRoom(browser, "let-in");
  await expect(browser.getByRole("listitem", { name: "Sam" })).toBeVisible();
  await frame(browser, "Let in by the check");
});

test("A question after joining", async ({ page: browser, request, flowDatabase }) => {
  linkSet(flowDatabase);
  story("Priya asks to join and says why. The check lets her in, and the community's link goes to her.");
  await messageUs(request, "447700900324", "Priya", "Hi PauseAI UK, I'd like to join (parents)", -10);
  await messageUs(request, "447700900324", "Priya", "I teach computing and want my students to hear about this", -8);
  await expect.poll(() => ourNewest("+447700900324")).toContain(LINK);
  story("Later she writes again with a question. It's no postcode or email, so it waits for staff.");
  await messageUs(request, "447700900324", "Priya", "Thanks! Is there a group that meets in Leeds?", 1);
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser);
  const priya = browser.getByRole("listitem", { name: "Priya" });
  // Her row's second line, then the same words in her chat.
  await expect(priya.getByText("Thanks! Is there a group that meets in Leeds?", { exact: true }).first()).toBeVisible();
  await frame(browser, "Her question, among those to check");
  story("A staff member replies, in a bubble of ours under her chat.");
  await priya.getByRole("button", { name: mailingsCopy.answers.reply }).click();
  const reply = "Yes! PauseAI Leeds meets on the first Tuesday of each month.";
  await priya.getByRole("textbox", { name: mailingsCopy.answers.answerLabel }).fill(reply);
  // The page comes to rest in one of two places as the reply is typed, by whether the box had finished growing
  // when the cursor was scrolled to. Its Send button in the middle of the window is the same place either way.
  await inView(priya.getByRole("button", { name: mailingsCopy.answers.send }));
  await frame(browser, "Writing the reply");
  await priya.getByRole("button", { name: mailingsCopy.answers.send }).click();
  story("The reply goes to her by WhatsApp. Her row stays where it was, open, the reply at the end of her chat.");
  await expect(priya.getByRole("textbox", { name: mailingsCopy.answers.answerLabel })).toHaveCount(0);
  await expect(priya.getByText(reply, { exact: true })).toBeVisible();
  await expect.poll(() => ourNewest("+447700900324")).toContain("PauseAI Leeds");
  await frame(browser, "The reply, at the end of her chat");
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900324") }, "Our reply, in WhatsApp");
  story("When the page next loads, she's no longer among those to check.");
  await openWaitingRoom(browser);
  await expect(browser.getByRole("listitem", { name: "Priya" })).toHaveCount(0);
  await frame(browser, "Nobody left to check");
  story("Among those let in, her chat says who sent each message of ours: the site, or the staff member who replied.");
  await openWaitingRoom(browser, "let-in");
  const answered = browser.getByRole("listitem", { name: "Priya" });
  // The row's second line has her replies run together, her question last.
  await answered.getByText("Is there a group that meets in Leeds?", { exact: false }).first().click();
  await expect(answered.getByText(mailingsCopy.answers.sentBy(staffEmail()), { exact: false })).toBeVisible();
  await inView(answered.getByText(reply, { exact: true }));
  await frame(browser, "Her chat, saying who sent ours");
});

test("From the audit log to an answer", async ({ page: browser, request, flowDatabase }) => {
  story('Tom asks to join, then answers only "hi". The check holds it, and an admin asks him why.');
  await messageUs(request, "447700900330", "Tom", "Hi PauseAI UK, I'd like to join (footer)", -15);
  await messageUs(request, "447700900330", "Tom", "hi", -12);
  await logIn(browser, flowDatabase, EVERYTHING);
  await openWaitingRoom(browser);
  const tom = browser.getByRole("listitem", { name: "Tom" });
  await tom.getByRole("button", { name: mailingsCopy.answers.reply }).click();
  const asked = "Hi Tom! What brings you to PauseAI UK?";
  await tom.getByRole("textbox", { name: mailingsCopy.answers.answerLabel }).fill(asked);
  await tom.getByRole("button", { name: mailingsCopy.answers.send }).click();
  // The answer box closes once the answer is sent and logged; till then its own words would pass for the sent answer's.
  await expect(tom.getByRole("textbox", { name: mailingsCopy.answers.answerLabel })).toHaveCount(0);
  await expect(tom.getByText(asked, { exact: true })).toBeVisible();
  story("The audit log has the answer, by Tom's name, with a link to his thread.");
  await browser.goto(`${BASE}${staffHref.auditLog}`);
  await hydrated(browser);
  const answer = browser.getByRole("row").filter({ hasText: "answer in waiting room" });
  // Tom isn't a supporter, so his name is words, then Thread → to his row.
  await expect(answer.getByRole("cell").filter({ hasText: /^Tom · / })).toBeVisible();
  await frame(browser, "The answer in the audit log");
  story("Thread opens the waiting room on his tab, his row open, at the answer.");
  await answer.getByRole("link", { name: broadcastsCopy.broadcastPages.threadLink }).click();
  await browser.waitForURL(/\/staff\/supporters\/waiting-room\?person=\d+#message-\d+$/);
  await hydrated(browser);
  await expect(browser.getByRole("listitem", { name: "Tom" }).getByText(asked, { exact: true })).toBeInViewport();
  await frame(browser, "Tom's chat, at the answer");
});

test("A reply written after the button's message", async ({ page: browser, request, flowDatabase }) => {
  linkSet(flowDatabase);
  story("Ravi asks to join, then answers by editing the button's message again, adding why after it.");
  await messageUs(request, "447700900329", "Ravi", "Hi PauseAI UK, I'd like to join (scotland)", -10);
  await messageUs(
    request,
    "447700900329",
    "Ravi",
    "Hi PauseAI UK, I'd like to join (scotland) I've campaigned on data centres in Edinburgh and want to help",
    -8,
  );
  story("It's a reply, not the button pressed again, so the check reads it, lets him in, and the link goes to him.");
  await expect.poll(() => ourNewest("+447700900329")).toContain(LINK);
  await textFrame(browser, OUR_CHAT, { words: ourNewest("+447700900329") }, "The link to the community");
});

test("A message that answers nothing", async ({ page: browser, request, flowDatabase }) => {
  story(
    "Kim messages our number. It answers no text of ours and doesn't ask to join, so it starts a chat in the waiting room, for staff to answer there.",
  );
  await messageUs(request, "447700900327", "Kim", "Is the march on Saturday still on if it rains?", -5);
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser);
  const kim = browser.getByRole("listitem", { name: "Kim" });
  // Kim's message is the row's second line, then the same words in the chat.
  await expect(kim.getByText("Is the march on Saturday still on if it rains?", { exact: true }).first()).toBeVisible();
  story("It waits among those to check, with no Approve or Reject, as Kim hasn't asked to join.");
  await expect(kim.getByRole("button", { name: page.letIn })).toHaveCount(0);
  await frame(browser, "Kim's message, among those to check");
  story("A staff member replies from the chat, and it goes to Kim by WhatsApp.");
  await kim.getByRole("button", { name: mailingsCopy.answers.reply }).click();
  await kim.getByRole("textbox", { name: mailingsCopy.answers.answerLabel }).fill("Yes, rain or shine! See you there.");
  await kim.getByRole("button", { name: mailingsCopy.answers.send }).click();
  await expect.poll(() => newestText("+447700900327")).toMatchObject({ words: "Yes, rain or shine! See you there." });
  story("Answered, Kim's chat moves to the other messages, till Kim writes again.");
  await openWaitingRoom(browser);
  await expect(browser.getByRole("listitem", { name: "Kim" })).toHaveCount(0);
  await openWaitingRoom(browser, "stray");
  await expect(browser.getByRole("listitem", { name: "Kim" })).toBeVisible();
  await frame(browser, "Among the other messages, answered");
});

// The menu's counts are in the sidebar, which a phone folds away.
test("Staff told someone waits", { tag: "@desktop-only" }, async ({ page: browser, request, flowDatabase }) => {
  story(
    'Lee asks to join, then answers only "hi". The check holds it. Nobody was waiting, so the admin, on All for the waiting room, is emailed, once, that someone is.',
  );
  await messageUs(request, "447700900328", "Lee", "Hi PauseAI UK, I'd like to join (footer)", -15);
  await messageUs(request, "447700900328", "Lee", "hi", -12);
  const subject = emailCopy.notificationCount(waitingRoomCopy.notification.title, 1);
  await expect.poll(() => newestEmail((email) => sentTo(email, ADMIN) && email.Subject === subject)).toBeTruthy();
  const told = newestEmail((email) => sentTo(email, ADMIN) && email.Subject === subject)!;
  await emailFrame(browser, told, "The email to the admins");
  story("Staff see how many wait beside Waiting room in the menu, on every page, till they've dealt with them.");
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await browser.goto(`${BASE}${staffHref.supporters}`);
  await hydrated(browser);
  await expect(
    browser.getByRole("link", { name: shellCopy.nav.parts["supporters/waiting-room"] }).getByRole("img", {
      name: shellCopy.nav.waiting.others(1),
    }),
  ).toBeVisible();
  await frame(browser, "The count beside Waiting room");
});

test("Dismissing an advert", async ({ page: browser, request, flowDatabase }) => {
  story("An investment club asks to join, and answers with an advert. The check holds it.");
  await messageUs(request, "447700900323", "Gains Club", "join (site)", -10);
  await messageUs(request, "447700900323", "Gains Club", "Our club: https://chat.whatsapp.com/AbC123", -8);
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser);
  const club = browser.getByRole("listitem", { name: "Gains Club" });
  await expect(club.getByText("It's an advert with a link.")).toBeVisible();
  story("Staff dismiss it, for good. It's among those dismissed, and nothing more goes to it.");
  await club.getByRole("button", { name: page.dismiss }).click();
  await expect(browser.getByRole("listitem", { name: "Gains Club" })).toHaveCount(0);
  await openWaitingRoom(browser, "dismissed");
  await expect(browser.getByRole("listitem", { name: "Gains Club" })).toBeVisible();
  await frame(browser, "Dismissed");
});

test("Changing the community's link", async ({ page: browser, flowDatabase }) => {
  linkSet(flowDatabase);
  story(
    "The community's link has been seen in public, so a staff member resets it in WhatsApp and pastes the new one.",
  );
  await logIn(browser, flowDatabase, WITH_SUPPORTERS);
  await openWaitingRoom(browser);
  const bubble = await openBubble(browser.getByRole("button", { name: page.link.title }));
  const field = bubble.getByRole("textbox", { name: page.link.label });
  await field.fill("https://example.com/not-a-link");
  await bubble.getByRole("button", { name: page.link.save }).click();
  await expect(bubble.getByText(page.refused["not-a-link"])).toBeVisible();
  await frame(browser, "A link that isn't one");
  story("With the new link, the bubble closes. Opened again, it shows the link, and who set it.");
  await field.fill("https://chat.whatsapp.com/NewFixtureInvite?s=cl");
  await bubble.getByRole("button", { name: page.link.save }).click();
  await expect(bubble).toHaveCount(0);
  const reopened = await openBubble(browser.getByRole("button", { name: page.link.title }));
  await expect(reopened.getByText("chat.whatsapp.com/NewFixtureInvite", { exact: true })).toBeVisible();
  await frame(browser, "The new link, and who set it");
});
