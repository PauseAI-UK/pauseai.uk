import { staffHref } from "@/lib/staff-links";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { query } from "@/lib/server/db.server";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { sql } from "@/tests/build";
import { server } from "@/tests/fixtures/msw";
import { notifications, type Notification } from "@/tests/notifications";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { docFromText } from "@/lib/letters/format";
import { addFollower } from "@/tests/broadcast-fixtures";
import { createBroadcastDraft } from "./new-draft.server";
import { waitingRoomCopy, waitingRoomProblems } from "./waiting-room-copy";
import { broadcastProblems } from "./copy";
import { emailCopy } from "@/lib/email/copy";
import { sweepNotifications } from "@/lib/email/notify.server";
import { countWaitingRoom, REMIND_HOURS, toCheck, waitingRoomWaits } from "./waiting-room-count.server";
import { joiningReason } from "./waiting-room-reply.server";
import {
  communityLink,
  dismiss,
  answerWaiting,
  keepStray,
  letInByStaff,
  messagedByStaff,
  nothingToDo,
  receiveWaitingRoomMessage,
  setCommunityLink,
  textFailed,
  waitingRoom,
  waitingRoomAt,
  waitingTabOf,
  type Incoming,
} from "./waiting-room.server";

const JANE = "+447700900123";
const LINK = "https://chat.whatsapp.com/TestInvite";
const texts = waitingRoomCopy.texts;
const notified = waitingRoomCopy.notification;

/** The waiting room's notification, if it's open: how many it counts. */
const open = () =>
  query<{ people: number }>(
    "SELECT (facts->>'people')::int AS people FROM notifications WHERE kind = 'waiting-room' AND ended_at IS NULL",
  );

let sent: Notification[];
/** What WhatsApp was asked to send: to whom, and the words. */
let said: { to: string; words: string }[];
/** Whether WhatsApp refuses what we send as we send it, as it does a number it can't reach. */
let refusing: boolean;

beforeEach(() => {
  vi.stubEnv("WHATSAPP_TOKEN", "token");
  vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
  vi.stubEnv("ANTHROPIC_API_KEY", "key");
  vi.spyOn(console, "error").mockImplementation(() => {});
  said = [];
  refusing = false;
  server.use(
    http.post(/graph\.facebook\.com\/.*\/messages$/, async ({ request }) => {
      const body = (await request.json()) as { to: string; text: { body: string } };
      if (refusing) return HttpResponse.json({ error: { code: 131030, message: "Not allowed" } }, { status: 400 });
      said.push({ to: `+${body.to}`, words: body.text.body });
      return HttpResponse.json({ messages: [{ id: `wamid.ours-${said.length}` }] });
    }),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

let ids = 0;
/** An hour ago: each message comes a second after the last, in WhatsApp's day to hear from us. */
const START = Date.now() - 60 * 60_000;
/** A message from Jane, unless it says another number: words, a photo, or quoting a message of ours. */
const from = (words: string | null, more: Partial<Incoming> = {}): Incoming => ({
  number: JANE,
  messageId: `wamid.in-${++ids}`,
  at: new Date(START + ids * 1000),
  kept: words === null ? { kind: "image", body: null } : { kind: null, body: words },
  profileName: "Jane",
  ...more,
});

const JOIN = "Hi PauseAI UK, I'd like to join (parents)";
const REASON = "I'm a parent worried about AI and my kids, LS6 1AA jane.smith@example.com";

/** Jane, as the waiting room keeps her. */
const jane = async () => {
  const [row] = await query<{
    state: string;
    heldWhy: string | null;
    decidedBy: string | null;
    linkSent: boolean;
    checking: boolean;
    cameFrom: string | null;
    name: string;
  }>(
    `SELECT state, held_why AS "heldWhy", decided_by AS "decidedBy", link_sent_at IS NOT NULL AS "linkSent",
       checking_sent_at IS NOT NULL AS checking, came_from AS "cameFrom", profile_name AS name
     FROM waiting_room WHERE number = $1`,
    [JANE],
  );
  return row;
};

/** The form entry she became. */
const entry = async () => {
  const [row] = await query<{ form: string; name: string; email: string | null; postcode: string | null; utm: string }>(
    `SELECT f.form, f.name, f.email, f.postcode, f.utm_source AS utm FROM waiting_room w
     JOIN form_entries f ON f.id = w.entry_id WHERE w.number = $1`,
    [JANE],
  );
  return row;
};

const setLink = () => setCommunityLink(LINK, "jo@pauseai.uk");

/** Jane asks and replies, so is held, or let in where the link is set and her reply passes. */
async function asksAndReplies(reply: string | null) {
  await receiveWaitingRoomMessage(from(JOIN));
  await receiveWaitingRoomMessage(from(reply));
}

describeWithDatabase("the waiting room", () => {
  useTestDatabase();
  // After the database is emptied, so it keeps the admin notifications() adds.
  beforeEach(async () => {
    sent = await notifications();
  });

  it("welcomes a message asking to join, keeping where they came from and their name", async () => {
    expect(await receiveWaitingRoomMessage(from(JOIN))).toBe(true);
    expect(said).toEqual([{ to: JANE, words: texts.welcome }]);
    expect(await jane()).toMatchObject({ state: "asked", cameFrom: "parents", name: "Jane" });
  });

  it("leaves a message from someone not in it that doesn't ask to join, or that quotes a message of ours that isn't its", async () => {
    expect(await receiveWaitingRoomMessage(from("Thanks for the update"))).toBe(false);
    expect(await receiveWaitingRoomMessage(from(JOIN, { quoted: "wamid.broadcast" }))).toBe(false);
    expect(said).toEqual([]);
  });

  it("takes each message once, though WhatsApp send it twice, and asks to join only once a number", async () => {
    const message = from(JOIN);
    await receiveWaitingRoomMessage(message);
    expect(await receiveWaitingRoomMessage(message)).toBe(true);
    expect(said).toHaveLength(1);
    const [{ n }] = await query<{ n: number }>("SELECT count(*)::int AS n FROM waiting_room_messages WHERE NOT ours");
    expect(n).toBe(1);
  });

  it("lets in a reply that passes the check: a supporter, by text, sent the link", async () => {
    await setLink();
    await asksAndReplies(REASON);
    expect(await jane()).toMatchObject({ state: "let-in", decidedBy: null, linkSent: true });
    expect(said.at(-1)).toEqual({ to: JANE, words: texts.link(LINK) });
    expect(await entry()).toEqual({
      form: "whatsapp-join",
      name: "Jane",
      email: "jane.smith@example.com",
      postcode: "LS6 1AA",
      utm: "parents",
    });
    const [{ supporters }] = await query<{ supporters: number }>(
      "SELECT count(DISTINCT supporter_id)::int AS supporters FROM supporter_links",
    );
    expect(supporters).toBe(1);
  });

  it("logs each message of ours with its send, and counts the link as not sent once WhatsApp fails it after all", async () => {
    await setLink();
    await asksAndReplies(REASON);
    expect(
      await query(
        `SELECT s.purpose, s.address, s.message_id AS id, m.body FROM sends s
         JOIN waiting_room_messages m ON m.id = s.waiting_room_message_id ORDER BY s.id`,
      ),
    ).toEqual([
      { purpose: "waiting-room", address: JANE, id: "wamid.ours-1", body: texts.welcome },
      { purpose: "waiting-room", address: JANE, id: "wamid.ours-2", body: texts.link(LINK) },
    ]);
    // Our own messages don't keep WhatsApp's ID: their sends do.
    expect(await query("SELECT 1 FROM waiting_room_messages WHERE ours AND provider_message_id IS NOT NULL")).toEqual(
      [],
    );
    const ours = async () => {
      const [person] = (await waitingRoom("let-in")).people;
      return person.messages.filter((message) => message.ours).map((message) => message.receipt);
    };
    expect(await ours()).toEqual([{ kind: "sent" }, { kind: "sent" }]);
    const [welcome, link] = await query<{ id: number; send: number }>(
      "SELECT waiting_room_message_id::int AS id, id::int AS send FROM sends ORDER BY id",
    );
    // The welcome failing is shown, and leaves the link as it was.
    await addRow("send_events", { send_id: welcome.send, kind: "failed", details: { title: "Re-engagement message" } });
    await textFailed(welcome.id);
    expect(await jane()).toMatchObject({ linkSent: true });
    await addRow("send_events", { send_id: link.send, kind: "failed", details: {} });
    await textFailed(link.id);
    expect(await jane()).toMatchObject({ linkSent: false });
    expect(await ours()).toEqual([
      { kind: "failed", why: "Re-engagement message" },
      { kind: "failed", why: null },
    ]);
  });

  it("leaves a supporter the name another record gives, not their WhatsApp name", async () => {
    await addFormEntry("march-2026-11", {
      name: "Jane Smith",
      email: "jane.smith@example.com",
      phone: null,
      city: null,
      postcode: null,
      consent: true,
      utmSource: null,
    });
    await setLink();
    await asksAndReplies(REASON);
    const [jane] = await query<{ name: string; sources: string[] }>("SELECT name, sources FROM supporters_summary");
    expect(jane).toEqual({ name: "Jane Smith", sources: ["march-2026-11", "whatsapp-join"] });
  });

  it("sends the link alone to someone who gave no postcode or email", async () => {
    await setLink();
    await asksAndReplies("I'm worried about where AI is heading");
    expect(said.at(-1)).toEqual({ to: JANE, words: texts.link(LINK) });
  });

  it("holds a reply the check holds, with why", async () => {
    await setLink();
    await asksAndReplies("hi");
    expect(await jane()).toMatchObject({ state: "held", heldWhy: "It gives no reason for joining." });
    expect(said).toHaveLength(1);
  });

  it("holds a reply that passes while no link is set, and one the check couldn't be asked of", async () => {
    await asksAndReplies(REASON);
    expect(await jane()).toMatchObject({ state: "held", heldWhy: null });
    server.use(http.post("https://api.anthropic.com/v1/messages", () => HttpResponse.json({}, { status: 500 })));
    await setLink();
    await receiveWaitingRoomMessage(from(JOIN, { number: "+447700900456" }));
    await receiveWaitingRoomMessage(from(REASON, { number: "+447700900456" }));
    const [other] = await query<{ state: string; why: string | null }>(
      "SELECT state, held_why AS why FROM waiting_room WHERE number = '+447700900456'",
    );
    expect(other).toEqual({ state: "held", why: null });
    expect(console.error).toHaveBeenCalledWith(waitingRoomProblems.checkFailed().what, expect.any(String));
  });

  it("takes the button pressed again, before a reply, as no reply", async () => {
    await setLink();
    await asksAndReplies(JOIN);
    expect(await jane()).toMatchObject({ state: "asked" });
  });

  it("checks a reply written after the button's own message, with its code, as a reply", async () => {
    await setLink();
    await asksAndReplies(`${JOIN} ${REASON}`);
    expect(await jane()).toMatchObject({ state: "let-in", linkSent: true });
  });

  it("checks a reply written before the code, as a reply", async () => {
    await setLink();
    await asksAndReplies(`${REASON}, I'd like to join (parents)`);
    expect(await jane()).toMatchObject({ state: "let-in", linkSent: true });
  });

  it("checks a reply with no words, a photo or voice note, as a reply", async () => {
    await setLink();
    await asksAndReplies(null);
    expect(await jane()).toMatchObject({ state: "held" });
  });

  it("takes another page's button pressed, in any case and spacing, as no reply", async () => {
    await setLink();
    await asksAndReplies("hi pauseai uk,  I’d like to join (footer)");
    expect(await jane()).toMatchObject({ state: "asked" });
  });

  it("tells someone held who writes again that we'll check, once", async () => {
    await asksAndReplies("hi");
    await receiveWaitingRoomMessage(from("hello?"));
    await receiveWaitingRoomMessage(from("anyone?"));
    expect(said.map((message) => message.words)).toEqual([texts.welcome, texts.checking]);
    expect(await jane()).toMatchObject({ checking: true });
  });

  it("checks again when someone held writes again, letting them in once all they've said passes", async () => {
    await setLink();
    await asksAndReplies("hi");
    await receiveWaitingRoomMessage(from("I teach and worry about AI"));
    expect(await jane()).toMatchObject({ state: "let-in", linkSent: true, checking: false });
    expect(said.map((message) => message.words)).toEqual([texts.welcome, texts.link(LINK)]);
  });

  it("keeps why someone held was held when the check can't be asked again", async () => {
    await asksAndReplies("hi");
    server.use(http.post("https://api.anthropic.com/v1/messages", () => HttpResponse.json({}, { status: 500 })));
    await receiveWaitingRoomMessage(from("hello?"));
    expect(await jane()).toMatchObject({ state: "held", heldWhy: "It gives no reason for joining.", checking: true });
  });

  it("asks why, once, when a reply is only a postcode and email, then lets them in on their reason, keeping both", async () => {
    await setLink();
    await asksAndReplies("LS6 1AA jane.smith@example.com");
    expect(said.at(-1)).toEqual({ to: JANE, words: texts.askWhy });
    expect(await jane()).toMatchObject({ state: "asked" });
    await receiveWaitingRoomMessage(from("I'm worried about AI and my kids"));
    expect(await jane()).toMatchObject({ state: "let-in" });
    expect(await entry()).toMatchObject({ postcode: "LS6 1AA", email: "jane.smith@example.com" });
  });

  it("holds a reply that's only a postcode or email once we've asked why, or when asking doesn't go", async () => {
    await setLink();
    await asksAndReplies("LS6 1AA");
    await receiveWaitingRoomMessage(from("my email is jane.smith@example.com"));
    expect(await jane()).toMatchObject({ state: "held", heldWhy: "It gives only a postcode and email." });
    expect(said.filter((message) => message.words === texts.askWhy)).toHaveLength(1);
    await receiveWaitingRoomMessage(from(JOIN, { number: "+447700900456" }));
    refusing = true;
    await receiveWaitingRoomMessage(from("E15", { number: "+447700900456" }));
    const [other] = await query<{ state: string }>("SELECT state FROM waiting_room WHERE number = '+447700900456'");
    expect(other.state).toBe("held");
  });

  it("holds someone held whose replies are only a postcode and email, without asking why", async () => {
    server.use(
      // Refused, as a failure that passes by itself would be asked again.
      http.post("https://api.anthropic.com/v1/messages", () => HttpResponse.json({}, { status: 400 }), { once: true }),
    );
    await asksAndReplies("E15");
    expect(await jane()).toMatchObject({ state: "held", heldWhy: null });
    await receiveWaitingRoomMessage(from("jane.smith@example.com"));
    expect(await jane()).toMatchObject({ state: "held", heldWhy: "It gives only a postcode and email." });
    expect(said.filter((message) => message.words === texts.askWhy)).toEqual([]);
  });

  it("keeps a new profile name", async () => {
    await receiveWaitingRoomMessage(from(JOIN));
    await receiveWaitingRoomMessage(from(null, { profileName: "Jane S" }));
    await receiveWaitingRoomMessage(from(null, { profileName: undefined }));
    expect(await jane()).toMatchObject({ name: "Jane S" });
  });

  it("doesn't send the link when WhatsApp won't take it, nor later, but again if they ask to join again", async () => {
    await setLink();
    await receiveWaitingRoomMessage(from(JOIN));
    refusing = true;
    await receiveWaitingRoomMessage(from(REASON));
    expect(await jane()).toMatchObject({ state: "let-in", linkSent: false });
    expect(console.error).toHaveBeenCalledWith(waitingRoomProblems.notSent({ code: 131030 }).what);
    refusing = false;
    await receiveWaitingRoomMessage(from("thanks!"));
    expect(await jane()).toMatchObject({ linkSent: false });
    await receiveWaitingRoomMessage(from("Can I join again? lost the link"));
    expect(await jane()).toMatchObject({ linkSent: true });
    await receiveWaitingRoomMessage(from("I'd like to join, lost it again"));
    expect(said.filter((message) => message.words.startsWith(texts.link(LINK)))).toHaveLength(2);
  });

  it("keeps a postcode or email they send later, and has anything else wait for staff, emailed once as the waiting room's notification", async () => {
    await setLink();
    await asksAndReplies("I'm worried about where AI is heading");
    await receiveWaitingRoomMessage(from("My postcode is E15 by the way"));
    expect(await entry()).toMatchObject({ postcode: "E15", email: null });
    await receiveWaitingRoomMessage(from("jane.smith@example.com is my email address, thanks"));
    expect(await entry()).toMatchObject({ postcode: "E15", email: "jane.smith@example.com" });
    expect(sent).toEqual([]);
    // After she was let in, by WhatsApp's clock.
    await receiveWaitingRoomMessage(from("When is the next march?", { at: new Date(Date.now() + 60_000) }));
    await receiveWaitingRoomMessage(from(null, { at: new Date(Date.now() + 2 * 60_000) }));
    expect(sent.map((message) => message.Subject)).toEqual([emailCopy.notificationCount(notified.title, 1)]);
    expect(sent[0].TextBody).toContain(notified.detail(1));
    expect(sent[0].TextBody).toContain(`${notified.action}: https://pauseai.uk/staff/supporters/waiting-room`);
  });

  it("says nothing to someone dismissed", async () => {
    await asksAndReplies("hi");
    const [{ id }] = await query<{ id: number }>("SELECT id::int AS id FROM waiting_room");
    expect(await dismiss(id, "jo@pauseai.uk")).toEqual({ ok: true });
    await receiveWaitingRoomMessage(from("let me in"));
    expect(said).toHaveLength(1);
    expect(await jane()).toMatchObject({ state: "dismissed", decidedBy: "jo@pauseai.uk" });
  });

  it("reports a message WhatsApp took without saying its ID as not sent", async () => {
    server.use(http.post(/graph\.facebook\.com\/.*\/messages$/, () => HttpResponse.json({ messages: [] })));
    await receiveWaitingRoomMessage(from(JOIN));
    expect(console.error).toHaveBeenCalledWith(waitingRoomProblems.notSent({ code: 0 }).what);
  });

  it("reports a message whose send broke off once, by its send, as it may have gone", async () => {
    server.use(http.post(/graph\.facebook\.com\/.*\/messages$/, () => HttpResponse.error()));
    await receiveWaitingRoomMessage(from(JOIN));
    expect(console.error).toHaveBeenCalledWith(
      broadcastProblems.textNotSent({ purpose: "waiting-room" }).what,
      expect.anything(),
    );
    expect(console.error).not.toHaveBeenCalledWith(waitingRoomProblems.notSent({ code: 0 }).what);
    expect(await query("SELECT outcome FROM sends")).toEqual([{ outcome: "failed" }]);
  });

  it("sends no link to someone who asks again once there's none to send", async () => {
    await setLink();
    await asksAndReplies(REASON);
    await query("DELETE FROM waiting_room_links");
    await receiveWaitingRoomMessage(from("Can I join again?"));
    expect(said.filter((message) => message.words.startsWith(texts.link(LINK)))).toHaveLength(1);
  });

  it("takes a message quoting one of its own as its own", async () => {
    await receiveWaitingRoomMessage(from(JOIN));
    expect(await receiveWaitingRoomMessage(from("hi", { quoted: "wamid.ours-1" }))).toBe(true);
  });

  it("sends nothing while WhatsApp's keys aren't set, but keeps them", async () => {
    vi.stubEnv("WHATSAPP_TOKEN", "");
    expect(await receiveWaitingRoomMessage(from(JOIN))).toBe(true);
    expect(said).toEqual([]);
    expect(await jane()).toMatchObject({ state: "asked" });
  });
});

describeWithDatabase("staff in the waiting room", () => {
  useTestDatabase();
  // After the database is emptied, so it keeps the admin notifications() adds.
  beforeEach(async () => {
    sent = await notifications();
  });

  const janeId = async () => (await query<{ id: number }>("SELECT id::int AS id FROM waiting_room"))[0].id;

  /** What the audit log holds, oldest first. */
  const audited = () =>
    query<{ actor: string; action: string; details: object }>(
      "SELECT actor, action, details FROM audit_log ORDER BY id",
    );

  /** Who sent each of our messages, in the order they went. */
  const senders = async () =>
    (await query<{ by: string | null }>("SELECT sent_by AS by FROM waiting_room_messages WHERE ours ORDER BY id")).map(
      (message) => message.by,
    );

  it("are logged letting in, dismissing, answering, and Nothing to do, and named as each message's sender", async () => {
    await setLink();
    await receiveWaitingRoomMessage(from(JOIN));
    await receiveWaitingRoomMessage(soon("hi", 0));
    const id = await janeId();
    expect(await answerWaiting(id, docFromText("Hi Jane, what brings you here?"), "Jo@pauseai.uk")).toEqual({
      sent: true,
    });
    await letInByStaff(id, "sam@pauseai.uk");
    expect((await waitingRoom("let-in")).people[0].messages.filter((message) => message.ours)).toMatchObject([
      { sentBy: "pauseai.uk" },
      { sentBy: "jo@pauseai.uk" },
      { sentBy: "pauseai.uk" },
    ]);
    await receiveWaitingRoomMessage(soon("Thanks!", 1));
    await nothingToDo(id, "jo@pauseai.uk");
    await receiveWaitingRoomMessage(from(JOIN, { number: "+447700900456" }));
    const other = id + 1;
    await dismiss(other, "sam@pauseai.uk");
    // Dismissed already: nothing more is logged.
    await dismiss(other, "jo@pauseai.uk");
    const [answer] = await query<{ id: number }>(
      "SELECT id::int AS id FROM waiting_room_messages WHERE sent_by = 'jo@pauseai.uk'",
    );
    expect((await audited()).slice(1)).toEqual([
      { actor: "Jo@pauseai.uk", action: "answer in waiting room", details: { personId: id, messageId: answer.id } },
      { actor: "sam@pauseai.uk", action: "let in from waiting room", details: { personId: id } },
      { actor: "jo@pauseai.uk", action: "nothing to do in waiting room", details: { personId: id } },
      { actor: "sam@pauseai.uk", action: "dismiss from waiting room", details: { personId: other } },
    ]);
    // Jane's: the welcome, Jo's answer, the link; then the other number's welcome.
    expect(await senders()).toEqual(["pauseai.uk", "jo@pauseai.uk", "pauseai.uk", "pauseai.uk"]);
  });

  it("let someone held in, with what they gave as the check reads it, sending the link", async () => {
    await asksAndReplies(REASON);
    const id = await janeId();
    expect(await letInByStaff(id, "jo@pauseai.uk")).toEqual({ ok: false, reason: "no-link" });
    await setLink();
    expect(await letInByStaff(id, "jo@pauseai.uk")).toEqual({ ok: true });
    expect(await jane()).toMatchObject({ state: "let-in", decidedBy: "jo@pauseai.uk", heldWhy: null, linkSent: true });
    expect(await entry()).toMatchObject({ postcode: "LS6 1AA", email: "jane.smith@example.com" });
    // Let in already: nothing more.
    expect(await letInByStaff(id, "sam@pauseai.uk")).toEqual({ ok: true });
    expect(said.filter((message) => message.words === texts.link(LINK))).toHaveLength(1);
  });

  it("let someone in over a day after they last wrote without sending the link, as WhatsApp would fail it", async () => {
    // Held, as no link was set when she replied.
    await asksAndReplies(REASON);
    await setLink();
    await query("UPDATE waiting_room_messages SET at = at - interval '2 days' WHERE NOT ours");
    expect(await letInByStaff(await janeId(), "jo@pauseai.uk")).toEqual({ ok: true });
    expect(await jane()).toMatchObject({ state: "let-in", decidedBy: "jo@pauseai.uk", linkSent: false });
    expect(said.filter((message) => message.words === texts.link(LINK))).toEqual([]);
    expect(console.error).not.toHaveBeenCalled();
  });

  it("let someone in by messaging them from their own WhatsApp, kept and logged, our number sending nothing", async () => {
    // Held, as no link was set when she replied; and she could still be sent it.
    await asksAndReplies(REASON);
    await setLink();
    const id = await janeId();
    const before = said.length;
    expect(await messagedByStaff(id, "Jo@pauseai.uk")).toEqual({ ok: true });
    expect(await jane()).toMatchObject({ state: "let-in", decidedBy: "Jo@pauseai.uk", linkSent: false });
    expect(await entry()).toMatchObject({ postcode: "LS6 1AA", email: "jane.smith@example.com" });
    expect(said).toHaveLength(before);
    expect(await open()).toEqual([]);
    // Again, by someone else, once she's let in: they're the one kept, and she stays let in by Jo.
    expect(await messagedByStaff(id, "sam@pauseai.uk")).toEqual({ ok: true });
    const [person] = (await waitingRoom("let-in")).people;
    expect(person).toMatchObject({ decidedBy: "Jo@pauseai.uk", messagedBy: "sam@pauseai.uk", linkSentAt: null });
    expect(person.messagedAt).toBeInstanceOf(Date);
    const logged = await query<{ actor: string; action: string }>("SELECT actor, action FROM audit_log ORDER BY id");
    expect(logged.slice(1)).toEqual([
      { actor: "Jo@pauseai.uk", action: "let in from waiting room" },
      { actor: "Jo@pauseai.uk", action: "message from own WhatsApp in waiting room" },
      { actor: "sam@pauseai.uk", action: "message from own WhatsApp in waiting room" },
    ]);
  });

  it("leave someone rejected as they are when messaged, and are refused for someone gone", async () => {
    await asksAndReplies("hi");
    const id = await janeId();
    await dismiss(id, "jo@pauseai.uk");
    expect(await messagedByStaff(id, "sam@pauseai.uk")).toEqual({ ok: true });
    expect((await waitingRoom("dismissed")).people[0]).toMatchObject({ state: "dismissed", messagedBy: null });
    expect(await messagedByStaff(id + 1, "jo@pauseai.uk")).toEqual({ ok: false, reason: "gone" });
  });

  it("let in someone who hasn't replied, with nothing to read", async () => {
    await setLink();
    await receiveWaitingRoomMessage(from(JOIN));
    expect(await letInByStaff(await janeId(), "jo@pauseai.uk")).toEqual({ ok: true });
    expect(await entry()).toMatchObject({ postcode: null, email: null });
  });

  it("leave someone decided as they are, and can't decide for someone gone", async () => {
    await setLink();
    await asksAndReplies(REASON);
    const id = await janeId();
    expect(await dismiss(id, "jo@pauseai.uk")).toEqual({ ok: true });
    expect(await jane()).toMatchObject({ state: "let-in" });
    expect(await dismiss(id + 1, "jo@pauseai.uk")).toEqual({ ok: false, reason: "gone" });
    expect(await letInByStaff(id + 1, "jo@pauseai.uk")).toEqual({ ok: false, reason: "gone" });
  });

  it("set the community's link, as pasted, logged; and are refused one that isn't an invite link", async () => {
    expect(await communityLink()).toBeUndefined();
    expect(await setCommunityLink("https://example.com/x", "jo@pauseai.uk")).toEqual({
      ok: false,
      reason: "not-a-link",
    });
    expect(await setCommunityLink(` ${LINK}?s=cl `, "jo@pauseai.uk")).toEqual({ ok: true });
    expect(await communityLink()).toMatchObject({ link: LINK, setBy: "jo@pauseai.uk" });
    const [logged] = await query<{ action: string; details: object }>("SELECT action, details FROM audit_log");
    expect(logged).toEqual({ action: "set waiting room link", details: { link: LINK } });
  });

  it("open a link to someone on their tab, though they're older than those it lists, and to no tab for someone gone", async () => {
    await receiveWaitingRoomMessage(from(JOIN));
    const id = await janeId();
    expect(await waitingTabOf(id)).toBe("asked");
    expect(await waitingTabOf(id + 1)).toBeUndefined();
    // A hundred who asked after her fill the tab.
    await query(
      `INSERT INTO waiting_room (number, asked_at)
       SELECT '+4477009' || lpad(n::text, 5, '0'), now() + n * interval '1 minute' FROM generate_series(1, 100) n`,
    );
    const listed = async (shown?: number) => (await waitingRoom("asked", shown)).people.map((person) => person.id);
    expect(await listed()).not.toContain(id);
    expect((await listed(id)).at(-1)).toBe(id);
    expect(await listed(id)).toHaveLength(101);
    // Listed already, or on another tab: nobody added.
    const newest = (await listed())[0];
    expect(await listed(newest)).toHaveLength(100);
    expect(await waitingRoom("held", id)).toMatchObject({ people: [] });
    // As the page's address asks: her tab, her row open; a tab, or by default To check; and someone gone, the tab asked.
    expect(await waitingRoomAt("let-in", String(id))).toMatchObject({ state: "asked", opened: id });
    expect(await waitingRoomAt("let-in", undefined)).toMatchObject({ state: "let-in", opened: undefined });
    expect(await waitingRoomAt(undefined, "x")).toMatchObject({ state: "held", opened: undefined });
    expect(await waitingRoomAt("dismissed", String(id + 1000))).toMatchObject({
      state: "dismissed",
      opened: id + 1000,
    });
  });

  it("see each state's people with their chats, newest first, and how many are in each", async () => {
    await setLink();
    await asksAndReplies(REASON);
    await receiveWaitingRoomMessage(from(JOIN, { number: "+447700900456", profileName: "" }));
    const { people, counts } = await waitingRoom("let-in");
    expect(counts).toEqual({ held: 0, "let-in": 1, dismissed: 0, asked: 1, stray: 0 });
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({ number: JANE, profileName: "Jane", cameFrom: "parents", state: "let-in" });
    expect(people[0].supporterId).toEqual(expect.any(Number));
    expect(people[0].messages.map((message) => [message.ours, message.body])).toEqual([
      [false, JOIN],
      [true, texts.welcome],
      [false, REASON],
      [true, texts.link(LINK)],
    ]);
    // Why she joined, her reply, for her supporter page; none for someone who isn't one.
    expect(await joiningReason(people[0].supporterId!)).toEqual({ words: REASON, at: expect.any(Date) });
    expect(await joiningReason(people[0].supporterId! + 1)).toBeUndefined();
    expect((await waitingRoom("asked")).people[0]).toMatchObject({ profileName: "", supporterId: null });
  });

  /** A message from Jane `minutes` from now, as WhatsApp's clock has it. */
  const soon = (words: string, minutes: number) => from(words, { at: new Date(Date.now() + minutes * 60_000) });

  it("see someone let in who writes again among those to check, counted, till they answer them", async () => {
    await setLink();
    await asksAndReplies(REASON);
    expect((await waitingRoom("held")).people).toEqual([]);
    await receiveWaitingRoomMessage(soon("Is there a group in Leeds?", 1));
    const { people, counts } = await waitingRoom("held");
    expect(counts.held).toBe(1);
    expect(people[0]).toMatchObject({ number: JANE, state: "let-in", toAnswer: true, answerable: true });
    // Her postcode after it doesn't answer her question.
    await receiveWaitingRoomMessage(soon("LS6 1AA", 2));
    expect((await waitingRoom("held")).people).toHaveLength(1);
    expect(
      await answerWaiting(people[0].id, docFromText("Yes, PauseAI Leeds meets monthly."), "Jo@pauseai.uk"),
    ).toEqual({
      sent: true,
    });
    expect(said.at(-1)).toEqual({ to: JANE, words: "Yes, PauseAI Leeds meets monthly." });
    expect((await waitingRoom("held")).people).toEqual([]);
    const [dealt] = await query<{ by: string }>("SELECT dealt_by AS by FROM waiting_room");
    expect(dealt.by).toBe("jo@pauseai.uk");
  });

  it("see someone let in among those to check no more once there's nothing to do, till they write again", async () => {
    await setLink();
    await asksAndReplies(REASON);
    await receiveWaitingRoomMessage(soon("Thanks so much!", 1));
    const id = await janeId();
    // Staff press it a few minutes after her message.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 5 * 60_000 });
    expect(await nothingToDo(id, "jo@pauseai.uk")).toEqual({ ok: true });
    vi.useRealTimers();
    expect((await waitingRoom("held")).people).toEqual([]);
    await receiveWaitingRoomMessage(soon("One more thing: can I bring a friend?", 10));
    expect((await waitingRoom("held")).people).toHaveLength(1);
    expect(await nothingToDo(id + 1, "jo@pauseai.uk")).toEqual({ ok: false, reason: "gone" });
  });

  it("don't see someone let in who only sends their postcode later", async () => {
    await setLink();
    await asksAndReplies("I'm worried about where AI is heading");
    await receiveWaitingRoomMessage(soon("My postcode is E15", 1));
    expect((await waitingRoom("held")).people).toEqual([]);
  });

  it("answer someone held, but not with nothing, outside WhatsApp's day, someone dismissed, or when it fails", async () => {
    await receiveWaitingRoomMessage(from(JOIN));
    await receiveWaitingRoomMessage(soon("hi", 0));
    const id = await janeId();
    const words = docFromText("Hi Jane, what brings you here?");
    expect(await answerWaiting(id, docFromText(""), "jo@pauseai.uk")).toEqual({ sent: false, reason: "blank" });
    expect(await answerWaiting(id, "not a doc", "jo@pauseai.uk")).toEqual({ sent: false, reason: "blank" });
    expect(await answerWaiting(id + 1, words, "jo@pauseai.uk")).toEqual({ sent: false, reason: "gone" });
    refusing = true;
    expect(await answerWaiting(id, words, "jo@pauseai.uk")).toEqual({ sent: false, reason: "failed" });
    refusing = false;
    expect(await answerWaiting(id, words, "jo@pauseai.uk")).toEqual({ sent: true });
    expect(await jane()).toMatchObject({ state: "held" });
    await query("UPDATE waiting_room_messages SET at = at - interval '2 days' WHERE NOT ours");
    expect(await answerWaiting(id, words, "jo@pauseai.uk")).toEqual({ sent: false, reason: "window" });
    await dismiss(id, "jo@pauseai.uk");
    expect(await answerWaiting(id, words, "jo@pauseai.uk")).toEqual({ sent: false, reason: "gone" });
  });

  it("see someone held whom they've answered among those gone quiet, not counted or emailed, till they write again", async () => {
    await receiveWaitingRoomMessage(from(JOIN));
    await receiveWaitingRoomMessage(soon("hi", 0));
    const id = await janeId();
    // Staff answer a few minutes after her message.
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 5 * 60_000 });
    expect(await answerWaiting(id, docFromText("Hi Jane, what brings you here?"), "jo@pauseai.uk")).toEqual({
      sent: true,
    });
    vi.useRealTimers();
    const quiet = await waitingRoom("asked");
    expect(quiet.counts).toEqual({ held: 0, "let-in": 0, dismissed: 0, asked: 1, stray: 0 });
    expect(quiet.people[0]).toMatchObject({ state: "held", waitsOnThem: true });
    expect((await waitingRoom("held")).people).toEqual([]);
    expect(await toCheck()).toBe(0);
    expect(await open()).toEqual([]);
    await receiveWaitingRoomMessage(soon("hello", 10));
    expect((await waitingRoom("held")).people[0]).toMatchObject({ state: "held", waitsOnThem: false });
    expect((await waitingRoom("asked")).people).toEqual([]);
  });

  it("follow up someone gone quiet, within a day of their asking", async () => {
    await receiveWaitingRoomMessage(from(JOIN, { at: new Date() }));
    const words = docFromText("Still keen to join? Tell us a bit about why.");
    expect(await answerWaiting(await janeId(), words, "jo@pauseai.uk")).toEqual({ sent: true });
    expect(said.at(-1)).toEqual({ to: JANE, words: "Still keen to join? Tell us a bit about why." });
    expect(await jane()).toMatchObject({ state: "asked" });
  });

  it("are told by one notification when someone first waits, counting them, again every REMIND_HOURS while anyone does, ended once nobody does", async () => {
    await countWaitingRoom();
    expect(await open()).toEqual([]);
    await asksAndReplies("hi");
    expect(await open()).toEqual([{ people: 1 }]);
    expect(sent.map((message) => message.Subject)).toEqual([emailCopy.notificationCount(notified.title, 1)]);
    // Another waits: counted, and not emailed while it's open.
    await receiveWaitingRoomMessage(from(JOIN, { number: "+447700900456" }));
    await receiveWaitingRoomMessage(from("hello", { number: "+447700900456" }));
    expect(await open()).toEqual([{ people: 2 }]);
    expect(sent).toHaveLength(1);
    // Once REMIND_HOURS have passed since it was emailed, the sweep emails it again.
    await query(`UPDATE notification_sends SET sent_at = sent_at - interval '${REMIND_HOURS - 1} hours'`);
    await sweepNotifications([waitingRoomWaits]);
    expect(sent).toHaveLength(1);
    await query("UPDATE notification_sends SET sent_at = sent_at - interval '1 hour'");
    await sweepNotifications([waitingRoomWaits]);
    expect(sent.map((message) => message.Subject)).toEqual([
      emailCopy.notificationCount(notified.title, 1),
      emailCopy.notificationCount(notified.title, 2),
    ]);
    // Both rejected: nobody waits, so it ends.
    for (const { id } of await query<{ id: number }>("SELECT id::int AS id FROM waiting_room")) {
      await dismiss(id, "jo@pauseai.uk");
    }
    expect(await open()).toEqual([]);
    // Its words, though its page lists them, so it shows no strip.
    expect(waitingRoomWaits.words(3, {}, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: notified.title,
      detail: notified.detail(3),
      action: notified.action,
      href: staffHref.waitingRoom,
    });
    expect(await waitingRoomWaits.look({} as never)).toBeNull();
  });
});

describeWithDatabase("a stray message, answering no text and not asking to join", () => {
  useTestDatabase();
  // After the database is emptied, so it keeps the admin notifications() adds.
  beforeEach(async () => {
    sent = await notifications();
  });

  const KIM = "+447700900789";
  /** A message from Kim, who isn't in the waiting room. */
  const kim = (words: string | null, more: Partial<Incoming> = {}) =>
    from(words, { number: KIM, profileName: "Kim", ...more });
  const kims = async () => {
    const [row] = await query<{ id: number; state: string; askedAt: Date | null; cameFrom: string | null }>(
      `SELECT id::int AS id, state, asked_at AS "askedAt", came_from AS "cameFrom" FROM waiting_room WHERE number = $1`,
      [KIM],
    );
    return row;
  };

  it("is kept as a stray chat, counted in To check with the time it first wrote, once though WhatsApp sends it twice", async () => {
    const first = kim("Is the march still on if it rains?");
    expect(await keepStray(first)).toBe(true);
    expect(await keepStray(first)).toBe(false);
    expect(await kims()).toMatchObject({ state: "stray", askedAt: null, cameFrom: null });
    const { people, counts } = await waitingRoom("held");
    expect(counts).toMatchObject({ held: 1, stray: 0 });
    expect(people[0]).toMatchObject({
      number: KIM,
      profileName: "Kim",
      state: "stray",
      toAnswer: true,
      askedAt: first.at,
    });
    expect(await open()).toEqual([{ people: 1 }]);
    expect(said).toEqual([]);
  });

  it("joins its own chat with a later message, which waits for staff till they reply, then waits again", async () => {
    await keepStray(kim("Hello?", { at: new Date(Date.now() - 60_000) }));
    // Later messages come through the waiting room, as Kim's in it now.
    expect(await receiveWaitingRoomMessage(kim("Who is this?", { at: new Date() }))).toBe(true);
    const { id } = await kims();
    expect((await waitingRoom("held")).people[0].messages.map((message) => message.body)).toEqual([
      "Hello?",
      "Who is this?",
    ]);
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 60_000 });
    expect(await answerWaiting(id, docFromText("It's PauseAI UK!"), "jo@pauseai.uk")).toEqual({ sent: true });
    vi.useRealTimers();
    expect(said).toEqual([{ to: KIM, words: "It's PauseAI UK!" }]);
    expect((await waitingRoom("held")).people).toEqual([]);
    expect((await waitingRoom("stray")).people[0]).toMatchObject({ number: KIM, toAnswer: false });
    expect(await open()).toEqual([]);
    await receiveWaitingRoomMessage(kim("Thanks!", { at: new Date(Date.now() + 2 * 60_000) }));
    expect((await waitingRoom("held")).people[0]).toMatchObject({ number: KIM, toAnswer: true });
  });

  it("leaves To check with Nothing to do", async () => {
    await keepStray(kim("👍", { at: new Date(Date.now() - 60_000) }));
    expect(await nothingToDo((await kims()).id, "jo@pauseai.uk")).toEqual({ ok: true });
    expect((await waitingRoom("held")).people).toEqual([]);
    expect((await waitingRoom("stray")).counts.stray).toBe(1);
  });

  it("is welcomed, in the same chat, when it later asks to join", async () => {
    await keepStray(kim("Hello?"));
    const asking = kim(JOIN);
    await receiveWaitingRoomMessage(asking);
    expect(await kims()).toMatchObject({ state: "asked", askedAt: asking.at, cameFrom: "parents" });
    expect(said).toEqual([{ to: KIM, words: texts.welcome }]);
  });

  it("from someone we've texted, is welcomed only for the button's message, as their \"join\" may be about something else", async () => {
    const supporter = await addFollower("usr-kim", "kim@example.com", "Kim Lee", { phone: KIM });
    const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
    await addRow("broadcast_messages", {
      mailing_id: text,
      supporter_id: supporter,
      address: KIM,
      sent_at: sql("now()"),
    });
    await keepStray(kim("Hello?"));
    await receiveWaitingRoomMessage(kim("Can I join the march?"));
    expect(await kims()).toMatchObject({ state: "stray" });
    await receiveWaitingRoomMessage(kim(JOIN));
    expect(await kims()).toMatchObject({ state: "asked" });
  });

  it("can't be approved or rejected, as it hasn't asked to join", async () => {
    await keepStray(kim("Hello?"));
    const { id } = await kims();
    expect(await dismiss(id, "jo@pauseai.uk")).toEqual({ ok: true });
    await setLink();
    expect(await letInByStaff(id, "jo@pauseai.uk")).toEqual({ ok: true });
    expect(await kims()).toMatchObject({ state: "stray" });
  });
});
