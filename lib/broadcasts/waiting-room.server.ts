import "server-only";
import { textBackend, textSenderNumber } from "./channels.server";
import type { KeptWords } from "./whatsapp-messages";
import { defineKind, ended, notify } from "@/lib/email/notify.server";
import { refused, type FormResult } from "@/lib/form-result";
import { now } from "@/lib/now";
import type { PhoneNumber } from "@/lib/phone";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { sendText } from "@/lib/server/outside-services/whatsapp.server";
import { problem } from "@/lib/server/problems.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { checkDoc, isBlank, toText } from "@/lib/letters/format";
import type { AnswerResult } from "@/lib/mailings/answers";
import { inWindow } from "./answers.server";
import { checkReply, type Checked } from "./waiting-room-check.server";
import { waitingRoomCopy, waitingRoomProblems } from "./waiting-room-copy";
import { asksToJoin, endsAsTheButtons, inviteLink, WAITING_ROOM_PATH, type WaitingState } from "./waiting-room";

// The waiting room (docs/domain-concepts.md, "The waiting room"): a message
// asking to join, from a number we don't have in it, starts a chat, and our
// number asks why they're interested. Their reply goes to the check
// (./waiting-room-check.server.ts): one that passes is let in, made a form entry and sent
// the community's link; one that's only a postcode or email is asked why,
// once; the rest wait for staff, who let them in or dismiss them for good.
// Each message from someone held goes to the check again, with all they've
// said. Every message both ways is kept, for staff to read as a chat.

/** Someone in the waiting room, as the staff pages show them, with their chat, oldest first. */
export type WaitingPerson = {
  id: number;
  number: string;
  profileName: string;
  cameFrom: string | null;
  /** When they asked to join; for a stray number, which hasn't, when it first wrote. */
  askedAt: Date;
  state: WaitingState;
  heldWhy: string | null;
  decidedBy: string | null;
  decidedAt: Date | null;
  linkSentAt: Date | null;
  /** Who last answered them, a staff member, by a reply or Nothing to do; none for the site itself, or nobody. */
  dealtBy: string | null;
  /** Let in, and waiting for staff: their newest message came after our newest and after they were last answered. */
  toAnswer: boolean;
  /** Held, and answered by staff since their newest message: waiting on them, so among those gone quiet. */
  waitsOnThem: boolean;
  /** Whether WhatsApp still takes words of ours: within a day of their newest message. */
  answerable: boolean;
  /** The supporter they became once let in. */
  supporterId: number | null;
  messages: ChatMessage[];
};

/** A message in the chat: theirs, or ours, and when, as WhatsApp's clock or ours says. */
export type ChatMessage = { id: number; at: Date; ours: boolean; kind: string | null; body: string | null };

type Row = Omit<WaitingPerson, "messages" | "supporterId" | "answerable"> & {
  checkingSentAt: Date | null;
  entryId: number | null;
  theirsAt: Date | null;
};

/** Their newest message's time, of person `w`. */
const THEIRS_AT = "(SELECT max(m.at) FROM waiting_room_messages m WHERE m.person_id = w.id AND NOT m.ours)";

/**
 * Whether person `w` is let in, or stray, and waiting for staff: their
 * newest message came after our newest, as kept, and after they were let in
 * and last answered, as timed, as greatest() skips an answer there's none
 * of, and a stray number with neither waits.
 */
const TO_ANSWER = `(w.state IN ('let-in', 'stray')
  AND (SELECT max(m.id) FROM waiting_room_messages m WHERE m.person_id = w.id AND NOT m.ours)
    > coalesce((SELECT max(m.id) FROM waiting_room_messages m WHERE m.person_id = w.id AND m.ours), 0)
  AND ${THEIRS_AT} > coalesce(greatest(w.decided_at, w.dealt_at), '-infinity'))`;

/** Whether person `w` is held and staff have answered them since their newest message, so it's their turn. */
const WAITS_ON_THEM = `coalesce(w.state = 'held' AND w.dealt_at > ${THEIRS_AT}, false)`;

const COLUMNS = `w.id::int AS id, w.number, w.profile_name AS "profileName", w.came_from AS "cameFrom",
  coalesce(w.asked_at, (SELECT min(m.at) FROM waiting_room_messages m WHERE m.person_id = w.id)) AS "askedAt", w.state, w.held_why AS "heldWhy", w.decided_by AS "decidedBy", w.decided_at AS "decidedAt",
  w.link_sent_at AS "linkSentAt", w.checking_sent_at AS "checkingSentAt", w.entry_id::int AS "entryId",
  w.dealt_by AS "dealtBy", coalesce(${TO_ANSWER}, false) AS "toAnswer", ${WAITS_ON_THEM} AS "waitsOnThem",
  ${THEIRS_AT} AS "theirsAt"`;

async function personBy(where: string, value: string | number): Promise<Row | undefined> {
  const [row] = await query<Row>(`SELECT ${COLUMNS} FROM waiting_room w WHERE ${where} = $1`, [value]);
  return row;
}

/** The community's link: the one staff set last, with who set it and when, or none. */
export type CommunityLink = { link: string; setBy: string; setAt: Date };

export async function communityLink(): Promise<CommunityLink | undefined> {
  const [link] = await query<CommunityLink>(
    `SELECT link, set_by AS "setBy", set_at AS "setAt" FROM waiting_room_links ORDER BY set_at DESC, id DESC LIMIT 1`,
  );
  return link;
}

/**
 * Our number, for the link that opens a chat with it, while joining is
 * open: while there's a community link to send, and our number can be had.
 * None while it's closed.
 */
export async function joiningNumber(): Promise<string | undefined> {
  const [number, link] = await Promise.all([textSenderNumber(), communityLink()]);
  return number && link ? number : undefined;
}

/** A message from them, kept once: false if WhatsApp sent it before, as it may. */
async function keepTheirs(personId: number, messageId: string, at: Date, kept: KeptWords): Promise<boolean> {
  const added = await query(
    `INSERT INTO waiting_room_messages (person_id, at, ours, kind, body, provider_message_id)
     VALUES ($1, $2, false, $3, $4, $5) ON CONFLICT (provider_message_id) DO NOTHING RETURNING id`,
    [personId, at, kept.kind, kept.body, messageId],
  );
  return added.length > 0;
}

/**
 * Sends them words of ours, and keeps them in the chat. Says whether they
 * went: WhatsApp takes our own words only within a day of their last
 * message, and a failure is reported, not thrown.
 */
async function say(person: Row, words: string): Promise<boolean> {
  const backend = await textBackend();
  if (!backend) return false;
  const sent = await sendText(backend.keys, backend.number.id, person.number, words);
  if (!sent.sent) {
    problem(waitingRoomProblems.notSent({ code: sent.code ?? 0 }));
    return false;
  }
  await query(
    `INSERT INTO waiting_room_messages (person_id, at, ours, body, provider_message_id) VALUES ($1, $2, true, $3, $4)`,
    [person.id, now(), words, sent.id],
  );
  return true;
}

/** Sends someone let in the community's link; marks it sent if it went. Says whether it did. */
async function sendLink(person: Row): Promise<boolean> {
  const link = await communityLink();
  if (!link) return false;
  const sent = await say(person, waitingRoomCopy.texts.link(link.link));
  if (sent) await query("UPDATE waiting_room SET link_sent_at = $2 WHERE id = $1", [person.id, now()]);
  return sent;
}

/** Their words since the message that asked to join, one message a line, for the check. */
async function theirReply(personId: number): Promise<string> {
  const said = await query<{ body: string | null }>(
    `SELECT body FROM waiting_room_messages WHERE person_id = $1 AND NOT ours AND id > (
       SELECT min(id) FROM waiting_room_messages WHERE person_id = $1 AND NOT ours)
     ORDER BY id`,
    [personId],
  );
  return said.map((message) => message.body ?? "").join("\n");
}

/**
 * Lets someone in, by `by` (a staff member) or none (the check), with what
 * they gave: made a form entry, so a supporter, and sent the link, if
 * WhatsApp takes it: not more than a day after they last wrote, when the
 * staff page says it wasn't sent.
 */
async function letIn(person: Row, by: string | null, gave: Pick<Checked, "postcode" | "email">): Promise<void> {
  const entryId = await addFormEntry("whatsapp-join", {
    name: person.profileName,
    email: gave.email,
    // The phone domain keeps every number in the waiting room international.
    phone: person.number as PhoneNumber,
    city: null,
    postcode: gave.postcode,
    consent: true,
    utmSource: person.cameFrom,
  });
  await query(
    `UPDATE waiting_room SET state = 'let-in', decided_by = $2, decided_at = $3, entry_id = $4, held_why = NULL
     WHERE id = $1`,
    [person.id, by, now(), entryId],
  );
  await sendLink({ ...person, entryId });
}

/** Holds someone for staff, with the check's why, or none where it couldn't be asked. */
async function hold(personId: number, why: string | null): Promise<void> {
  await query("UPDATE waiting_room SET state = 'held', held_why = $2 WHERE id = $1", [personId, why]);
}

/** Whether we've said anything to them since our welcome: a staff member's words, or asking them why. */
async function saidSinceWelcome(personId: number): Promise<boolean> {
  const [{ ours }] = await query<{ ours: number }>(
    "SELECT count(*)::int AS ours FROM waiting_room_messages WHERE person_id = $1 AND ours",
    [personId],
  );
  return ours > 1;
}

/**
 * All they've said since asking to join, checked, and where it leaves them:
 * let in if it passes and there's a link to send; still asked if it's only
 * a postcode or email, and we've asked them why, unless we'd said more
 * already; else held, with the check's why, or the one they had where it
 * couldn't be asked.
 */
async function checkAndDecide(person: Row): Promise<WaitingState> {
  const checked = await checkReply(await theirReply(person.id));
  if (checked?.verdict === "pass" && (await communityLink())) {
    await letIn(person, null, checked);
    return "let-in";
  }
  if (
    checked?.verdict === "details" &&
    person.state === "asked" &&
    !(await saidSinceWelcome(person.id)) &&
    (await say(person, waitingRoomCopy.texts.askWhy))
  ) {
    return "asked";
  }
  await hold(person.id, checked ? (checked.verdict === "pass" ? null : checked.reason) : person.heldWhy);
  return "held";
}

/**
 * A later message from someone let in, which came at `at`: their postcode or
 * email, if it gives one, on the entry they became, which answers it, unless
 * a message before it waits for staff; else it waits for staff in the
 * waiting room, counted in its notification.
 */
async function laterMessage(person: Row, number: string, kept: KeptWords, at: Date): Promise<void> {
  const checked = kept.body ? await checkReply(kept.body) : null;
  if (checked?.postcode || checked?.email) {
    await query(
      "UPDATE form_entries SET postcode = coalesce($2, postcode), email = coalesce($3, email) WHERE id = $1",
      [person.entryId, checked.postcode, checked.email],
    );
    if (!person.toAnswer) {
      await query("UPDATE waiting_room SET dealt_by = NULL, dealt_at = $2 WHERE id = $1", [person.id, at]);
    }
    return;
  }
}

/** A message to our number, as the webhook has it: from whom, its ID, when, what it says, and the message of ours it quotes. */
export type Incoming = {
  number: string;
  messageId: string;
  at: Date;
  kept: KeptWords;
  quoted?: string;
  profileName?: string;
};

/** Whether we've sent `number` a broadcast. */
async function textedBefore(number: string): Promise<boolean> {
  const [sent] = await query("SELECT 1 FROM broadcast_messages WHERE address = $1 AND sent_at IS NOT NULL LIMIT 1", [
    number,
  ]);
  return Boolean(sent);
}

/**
 * A message to our number, if it's the waiting room's: one from someone in
 * it, unless it quotes a message of ours that isn't the waiting room's (a
 * broadcast's); or one asking to join from a number not in it: from someone
 * we've sent a broadcast, only the button's own message, its code in
 * brackets at its end, as theirs may be a reply to it; from anyone else,
 * "join" anywhere too. Says whether it was, so the webhook leaves it alone.
 */
export async function receiveWaitingRoomMessage(incoming: Incoming): Promise<boolean> {
  const { number, messageId, at, kept, quoted, profileName = "" } = incoming;
  if (quoted) {
    const [ours] = await query("SELECT 1 FROM waiting_room_messages WHERE provider_message_id = $1 AND ours", [quoted]);
    if (!ours) return false;
  }
  const words = kept.body ?? "";
  let person = await personBy("w.number", number);
  if (!person) {
    const asked = asksToJoin(words);
    if (!asked) return false;
    // From someone we text, "join" may be a reply about something else, so only the button's message will do.
    if (!endsAsTheButtons(words) && (await textedBefore(number))) return false;
    // Two first messages at once: the second fails here, and WhatsApp sends it again, to find them in it.
    const [{ id }] = await query<{ id: number }>(
      `INSERT INTO waiting_room (number, profile_name, came_from, asked_at) VALUES ($1, $2, $3, $4)
       RETURNING id::int AS id`,
      [number, profileName, asked.cameFrom, at],
    );
    person = (await personBy("w.id", id))!;
    await keepTheirs(person.id, messageId, at, kept);
    await say(person, waitingRoomCopy.texts.welcome);
    return true;
  }
  if (!(await keepTheirs(person.id, messageId, at, kept))) return true;
  if (profileName && profileName !== person.profileName) {
    await query("UPDATE waiting_room SET profile_name = $2 WHERE id = $1", [person.id, profileName]);
    person.profileName = profileName;
  }
  switch (person.state) {
    case "asked":
      // The button pressed again is no reply.
      if (!asksToJoin(words)?.cameFrom) await checkAndDecide(person);
      break;
    case "held":
      if ((await checkAndDecide(person)) !== "held") break;
      if (!person.checkingSentAt && (await say(person, waitingRoomCopy.texts.checking))) {
        await query("UPDATE waiting_room SET checking_sent_at = $2 WHERE id = $1", [person.id, now()]);
      }
      break;
    case "let-in":
      if (asksToJoin(words)) await sendLink(person);
      else await laterMessage(person, number, kept, at);
      break;
    case "stray":
      await strayMessage(person, words, at);
      break;
    case "dismissed":
      break;
  }
  await countWaitingRoom(undefined);
  return true;
}

/**
 * A later message from a stray number: if it asks to join, as one from a
 * new number would, they're welcomed, in the same chat; else it waits for
 * staff, as its newest message is theirs.
 */
async function strayMessage(person: Row, words: string, at: Date): Promise<void> {
  const asked = asksToJoin(words);
  if (!asked || (!endsAsTheButtons(words) && (await textedBefore(person.number)))) return;
  await query("UPDATE waiting_room SET state = 'asked', asked_at = $2, came_from = $3 WHERE id = $1", [
    person.id,
    at,
    asked.cameFrom,
  ]);
  await say(person, waitingRoomCopy.texts.welcome);
}

/**
 * Keeps a message to our number that answers no text of ours and isn't the
 * waiting room's (receiveWaitingRoomMessage), from a number not in it, as a
 * stray chat there, for staff to read and answer. Says whether it was new,
 * as WhatsApp may send one again.
 */
export async function keepStray(incoming: Incoming): Promise<boolean> {
  const { number, messageId, at, kept, profileName = "" } = incoming;
  // Two at once: the second's insert finds the first's row.
  const [{ id }] = await query<{ id: number }>(
    `INSERT INTO waiting_room (number, profile_name, state) VALUES ($1, $2, 'stray')
     ON CONFLICT (number) DO UPDATE SET profile_name = waiting_room.profile_name RETURNING id::int AS id`,
    [number, profileName],
  );
  const added = await keepTheirs(id, messageId, at, kept);
  await countWaitingRoom(undefined);
  return added;
}

/** Why staff can't let someone in or dismiss them: they've gone (erased), or there's no link to send. */
export type DecisionRefusal = "gone" | "no-link";

/**
 * Lets someone held, or who hasn't replied, in, by staff member `by`: what
 * they gave in the chat, as the check reads it, on the entry they become.
 * Someone decided meanwhile, or a stray number, is left as they are.
 */
export async function letInByStaff(id: number, by: string): Promise<FormResult<DecisionRefusal>> {
  const person = await personBy("w.id", id);
  if (!person) return refused("gone");
  // Decided, or a stray number, which hasn't asked to join.
  if (person.state !== "held" && person.state !== "asked") return { ok: true };
  if (!(await communityLink())) return refused("no-link");
  const reply = await theirReply(person.id);
  const checked = reply ? await checkReply(reply) : null;
  await letIn(person, by, { postcode: checked?.postcode ?? null, email: checked?.email ?? null });
  await countWaitingRoom(undefined);
  return { ok: true };
}

/** Dismisses someone for good, by staff member `by`. Someone decided meanwhile is left as they are. */
export async function dismiss(id: number, by: string): Promise<FormResult<"gone">> {
  const person = await personBy("w.id", id);
  if (!person) return refused("gone");
  await query(
    `UPDATE waiting_room SET state = 'dismissed', decided_by = $2, decided_at = $3
     WHERE id = $1 AND state IN ('asked', 'held')`,
    [id, by, now()],
  );
  await countWaitingRoom(undefined);
  return { ok: true };
}

/**
 * Sends staff member `by`'s answer, `body`, to person `id`, someone held,
 * gone quiet or let in, by WhatsApp, which takes it only within a day of their newest
 * message; sent, it answers them. Refused if they were rejected, or have gone.
 */
export async function answerWaiting(id: number, body: unknown, by: string): Promise<AnswerResult> {
  const doc = checkDoc(body);
  if (!doc || isBlank(doc)) return { sent: false, reason: "blank" };
  const person = await personBy("w.id", id);
  if (!person || person.state === "dismissed") return { sent: false, reason: "gone" };
  if (!person.theirsAt || !inWindow(person.theirsAt)) return { sent: false, reason: "window" };
  if (!(await say(person, toText(doc)))) return { sent: false, reason: "failed" };
  await query("UPDATE waiting_room SET dealt_by = $2, dealt_at = $3 WHERE id = $1", [id, by.toLowerCase(), now()]);
  await countWaitingRoom(undefined);
  return { sent: true };
}

/** Marks someone let in, or a stray number, as needing nothing more, by staff member `by`. Refused if they've gone. */
export async function nothingToDo(id: number, by: string): Promise<FormResult<"gone">> {
  const [done] = await query(
    "UPDATE waiting_room SET dealt_by = $2, dealt_at = $3 WHERE id = $1 AND state IN ('let-in', 'stray') RETURNING id",
    [id, by.toLowerCase(), now()],
  );
  if (!done) return refused("gone");
  await countWaitingRoom(undefined);
  return { ok: true };
}

/** Sets the community's link, by staff member `by`, as pasted: refused if it isn't an invite link. */
export async function setCommunityLink(pasted: string, by: string): Promise<FormResult<"not-a-link">> {
  const link = inviteLink(pasted);
  if (!link) return refused("not-a-link");
  await query("INSERT INTO waiting_room_links (link, set_by, set_at) VALUES ($1, $2, $3)", [link, by, now()]);
  await logChange(by, "set waiting room link", { link });
  return { ok: true };
}

/**
 * Each person's chat, keyed by their ID, in the order its messages came and
 * went: theirs are timed by WhatsApp's clock and ours by ours, so their
 * times may not say which came first.
 */
async function chats(ids: number[]): Promise<Map<number, ChatMessage[]>> {
  const messages = await query<ChatMessage & { personId: number }>(
    `SELECT id::int AS id, person_id::int AS "personId", at, ours, kind, body FROM waiting_room_messages
     WHERE person_id = ANY($1::bigint[]) ORDER BY id`,
    [ids],
  );
  const byPerson = new Map<number, ChatMessage[]>(ids.map((id) => [id, []]));
  for (const { personId, ...message } of messages) byPerson.get(personId)!.push(message);
  return byPerson;
}

const LISTED = `${COLUMNS}, l.supporter_id::int AS "supporterId"
  FROM waiting_room w LEFT JOIN supporter_links l ON l.form_entry_id = w.entry_id`;

async function withChats(rows: (Row & { supporterId: number | null })[]): Promise<WaitingPerson[]> {
  const byPerson = await chats(rows.map((row) => row.id));
  return rows.map((row) => ({
    id: row.id,
    number: row.number,
    profileName: row.profileName,
    cameFrom: row.cameFrom,
    askedAt: row.askedAt,
    state: row.state,
    heldWhy: row.heldWhy,
    decidedBy: row.decidedBy,
    decidedAt: row.decidedAt,
    linkSentAt: row.linkSentAt,
    dealtBy: row.dealtBy,
    toAnswer: row.toAnswer,
    waitsOnThem: row.waitsOnThem,
    answerable: Boolean(row.theirsAt && inWindow(row.theirsAt)),
    supporterId: row.supporterId,
    messages: byPerson.get(row.id)!,
  }));
}

/**
 * Which tab person `w` is on: their state's, but someone held whom staff
 * have answered is gone quiet till they write again, and someone let in
 * who's waiting for staff is to check (held's tab).
 */
const TAB = `CASE WHEN ${WAITS_ON_THEM} THEN 'asked' WHEN ${TO_ANSWER} THEN 'held' ELSE w.state END`;

/**
 * Everyone on one tab, newest first (by when they asked, or were decided;
 * those let in who are waiting for staff, by their newest message), with
 * their chats; and how many are on each.
 */
export async function waitingRoom(
  state: WaitingState,
): Promise<{ people: WaitingPerson[]; counts: Record<WaitingState, number> }> {
  const onTab = `${TAB} = $1`;
  const rows = await query<Row & { supporterId: number | null }>(
    `SELECT ${LISTED} WHERE ${onTab}
     ORDER BY CASE WHEN ${TO_ANSWER} OR w.state = 'stray' THEN ${THEIRS_AT} ELSE coalesce(w.decided_at, w.asked_at) END DESC,
       w.id DESC
     LIMIT 100`,
    [state],
  );
  const counted = await query<{ state: WaitingState; n: number }>(
    `SELECT ${TAB} AS state, count(*)::int AS n FROM waiting_room w GROUP BY 1`,
  );
  const counts = { held: 0, "let-in": 0, dismissed: 0, asked: 0, stray: 0 };
  for (const { state: each, n } of counted) counts[each] += n;
  return { people: await withChats(rows), counts };
}

/** Why someone joined: their reply to our welcome, in their own words, and when they sent it. */
export type JoiningReason = { words: string; at: Date };

/**
 * Why a supporter joined, if they came through the waiting room and were
 * approved: their reply, kept only in the chat, which their page shows with
 * their notes. None if they didn't reply.
 */
export async function joiningReason(supporterId: number): Promise<JoiningReason | undefined> {
  const [person] = await query<{ id: number; at: Date | null }>(
    `SELECT w.id::int AS id, (SELECT m.at FROM waiting_room_messages m WHERE m.person_id = w.id AND NOT m.ours
       ORDER BY m.id OFFSET 1 LIMIT 1) AS at
     FROM waiting_room w JOIN supporter_links l ON l.form_entry_id = w.entry_id
     WHERE l.supporter_id = $1 AND w.state = 'let-in'`,
    [supporterId],
  );
  if (!person?.at) return undefined;
  return { words: await theirReply(person.id), at: person.at };
}

/**
 * How many are in To check: those held whom staff haven't answered since
 * they last wrote, and those let in, or stray, whose newest message waits
 * for staff (TAB).
 */
export async function toCheck(): Promise<number> {
  const [{ n }] = await query<{ n: number }>(`SELECT count(*)::int AS n FROM waiting_room w WHERE ${TAB} = 'held'`);
  return n;
}

/** How long after the waiting room's notification was last emailed it's emailed again, while anyone waits. */
export const REMIND_HOURS = 12;

const notified = waitingRoomCopy.notification;

/** Everyone in To check, as one notification, counting them. Its page lists them, so it shows no strip. */
export const waitingRoomWaits = defineKind({
  kind: "waiting-room",
  look: async () => (await toCheck()) || null,
  words: (people) => ({
    title: notified.title,
    detail: notified.detail(people),
    action: notified.action,
    href: WAITING_ROOM_PATH,
  }),
  sweep: (_open, request) => countWaitingRoom(request),
});

/**
 * Counts those in To check: opening the waiting room's notification when
 * someone first waits, emailed with a link to the site `request` came to;
 * emailing it again once REMIND_HOURS have passed since it last was, while
 * anyone still waits; and ending it once nobody does.
 */
export async function countWaitingRoom(request: Request | undefined): Promise<void> {
  const people = await toCheck();
  if (!people) return ended("waiting-room", { nothing: true });
  const [{ last }] = await query<{ last: Date | null }>(
    `SELECT max(s.sent_at) AS last FROM notifications n JOIN notification_sends s ON s.notification_id = n.id
     WHERE n.kind = 'waiting-room' AND n.ended_at IS NULL`,
  );
  const due = last !== null && now().getTime() - last.getTime() >= REMIND_HOURS * 60 * 60 * 1000;
  await notify(waitingRoomWaits, { nothing: true }, { people }, request, { again: due });
}
