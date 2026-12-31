import "server-only";
import { textBackend, textSenderNumber } from "./providers.server";
import type { KeptWords } from "./text-reports.server";
import { refused, type FormResult } from "@/lib/form-result";
import { now } from "@/lib/now";
import type { PhoneNumber } from "@/lib/phone";
import type { ProviderOf } from "@/lib/providers";
import { logChange } from "@/lib/server/audit.server";
import { query } from "@/lib/server/db.server";
import { sendText } from "@/lib/server/outside-services/whatsapp.server";
import { problem } from "@/lib/server/problems.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { checkDoc, isBlank, toText } from "@/lib/letters/format";
import type { AnswerResult } from "@/lib/mailings/answers";
import { inWindow } from "./answers.server";
import { checkReply, type Checked } from "./waiting-room-check.server";
import { countWaitingRoom, TAB, THEIRS_AT, TO_ANSWER, WAITS_ON_THEM } from "./waiting-room-count.server";
import { theirReply } from "./waiting-room-reply.server";
import { waitingRoomCopy, waitingRoomProblems } from "./waiting-room-copy";
import {
  asksToJoin,
  endsAsTheButtons,
  inviteLink,
  onlyTheButtons,
  waitingStateOf,
  type WaitingState,
} from "./waiting-room";
import { rowId } from "@/lib/list-params";
import { waitingRoomJoinCopy } from "@/lib/content/pauseai-uk/whatsapp";
import { SITE_ACTOR } from "./broadcasts";
import { receiptOf, type Receipt } from "./receipts";
import { textSent } from "./whatsapp-texts.server";

// The waiting room (docs/concepts/broadcasts.md, "The waiting room"): a message
// asking to join, from a number we don't have in it, starts a chat, and our
// number asks why they're interested. Their reply goes to the check
// (./waiting-room-check.server.ts): one that passes is let in, made a form entry and sent
// the community's link; one that's only a postcode or email is asked why,
// once; the rest wait for staff, who let them in or dismiss them for good.
// Each message from someone held goes to the check again, with all they've
// said. Every message both ways is kept, for staff to read as a chat.

/** Who the waiting room's messages go by: WhatsApp alone, as it sends a WhatsApp community's link. */
const WAITING_ROOM_TEXTS = "whatsapp" satisfies ProviderOf<"text">;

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
  /** The staff member who last opened a chat with them in their own WhatsApp (messagedByStaff), and when. */
  messagedBy: string | null;
  messagedAt: Date | null;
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

/**
 * A message in the chat: theirs, or ours, and when, as WhatsApp's clock or
 * ours says. Ours has who sent it, a staff member or the site itself
 * (SITE_ACTOR), but none for those sent before the site kept it.
 */
export type ChatMessage = {
  id: number;
  at: Date;
  ours: boolean;
  kind: string | null;
  body: string | null;
  sentBy: string | null;
  /** What WhatsApp said became of one of ours; none for theirs. */
  receipt: Receipt | null;
};

/** What WhatsApp said of a text, as its send's events keep it. */
type SendEventRow = { kind: string; details: Record<string, unknown> };

type Row = Omit<WaitingPerson, "messages" | "supporterId" | "answerable"> & {
  checkingSentAt: Date | null;
  entryId: number | null;
  theirsAt: Date | null;
};

const COLUMNS = `w.id::int AS id, w.number, w.profile_name AS "profileName", w.came_from AS "cameFrom",
  coalesce(w.asked_at, (SELECT min(m.at) FROM waiting_room_messages m WHERE m.person_id = w.id)) AS "askedAt", w.state, w.held_why AS "heldWhy", w.decided_by AS "decidedBy", w.decided_at AS "decidedAt",
  w.link_sent_at AS "linkSentAt", w.messaged_by AS "messagedBy", w.messaged_at AS "messagedAt", w.checking_sent_at AS "checkingSentAt", w.entry_id::int AS "entryId",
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
     VALUES ($1, $2, false, $3, $4, $5) ON CONFLICT (org_id, provider_message_id) DO NOTHING RETURNING id`,
    [personId, at, kept.kind, kept.body, messageId],
  );
  return added.length > 0;
}

/** What became of words of ours: sent, as the chat's message `id`, or not, as it's over a day since they last wrote (`window`), or WhatsApp refused them (`failed`). */
type Said = { sent: true; id: number } | { sent: false; reason: "window" | "failed" };

/**
 * Sends them words of ours, from staff member `by` or the site itself, and
 * keeps them in the chat. WhatsApp takes our own words only within a day of
 * their newest message, and past it takes the send but fails it later, so
 * none go then. Words are kept before they go, so their send is kept with
 * them, and forgotten if they didn't go. A failure is reported, not thrown.
 */
async function say(person: Row, words: string, by = SITE_ACTOR): Promise<Said> {
  // Theirs as kept now: the person may have been read before their newest message was.
  const [{ theirsAt }] = await query<{ theirsAt: Date | null }>(
    `SELECT ${THEIRS_AT} AS "theirsAt" FROM waiting_room w WHERE w.id = $1`,
    [person.id],
  );
  if (!theirsAt || !inWindow(WAITING_ROOM_TEXTS, theirsAt)) return { sent: false, reason: "window" };
  const backend = await textBackend();
  if (!backend) return { sent: false, reason: "failed" };
  const [kept] = await query<{ id: number }>(
    `INSERT INTO waiting_room_messages (person_id, at, ours, body, sent_by)
     VALUES ($1, $2, true, $3, $4) RETURNING id::int AS id`,
    [person.id, now(), words, by.toLowerCase()],
  );
  const text = {
    purpose: "waiting-room",
    from: backend.number.number,
    to: person.number,
    of: { kind: "waiting-room", id: kept.id },
  } as const;
  const { result, code } = await textSent(text, () => sendText(backend.keys, backend.number.id, person.number, words));
  if (result.sent) return { sent: true, id: kept.id };
  await query("DELETE FROM waiting_room_messages WHERE id = $1", [kept.id]);
  // One whose send broke off is reported by its send (textSent).
  if (result.why !== "may-have-gone") problem(waitingRoomProblems.notSent({ code: code ?? 0 }));
  return { sent: false, reason: "failed" };
}

/** Sends someone let in the community's link; marks it sent, as when its message went, if it did. Says whether it did. */
async function sendLink(person: Row): Promise<boolean> {
  const link = await communityLink();
  if (!link) return false;
  const said = await say(person, waitingRoomCopy.texts.link(link.link));
  if (said.sent) {
    await query(
      "UPDATE waiting_room w SET link_sent_at = m.at FROM waiting_room_messages m WHERE w.id = $1 AND m.id = $2",
      [person.id, said.id],
    );
  }
  return said.sent;
}

/**
 * What a message of ours that WhatsApp failed later does, its failure kept
 * on its send: the link, if that's what it was, counts as not sent, so
 * staff see it didn't go. The link's message is the one sent when the link
 * was marked sent (sendLink).
 */
export async function textFailed(messageId: number): Promise<void> {
  await query(
    `UPDATE waiting_room w SET link_sent_at = NULL FROM waiting_room_messages m
     WHERE m.id = $1 AND w.id = m.person_id AND w.link_sent_at = m.at`,
    [messageId],
  );
}

/**
 * Lets someone in, by `by` (a staff member) or none (the check), with what
 * they gave: made a form entry, so a supporter. The link is for whoever
 * calls this to send.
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
}

/** Lets someone held or gone quiet in, by staff member `by`, with the postcode and email in what they've said, logged. */
async function letInAsStaff(person: Row, by: string): Promise<void> {
  const reply = await theirReply(person.id);
  const checked = reply ? await checkReply(reply) : null;
  await letIn(person, by, { postcode: checked?.postcode ?? null, email: checked?.email ?? null });
  await logChange(by, "let in from waiting room", { personId: person.id });
}

/** Whether someone waits to be let in: not decided, and not a stray number, which hasn't asked to join. */
const undecided = (person: Row) => person.state === "held" || person.state === "asked";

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
    await sendLink(person);
    return "let-in";
  }
  if (
    checked?.verdict === "details" &&
    person.state === "asked" &&
    !(await saidSinceWelcome(person.id)) &&
    (await say(person, waitingRoomCopy.texts.askWhy)).sent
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
    const [ours] = await query("SELECT 1 FROM sends WHERE message_id = $1 AND waiting_room_message_id IS NOT NULL", [
      quoted,
    ]);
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
      // The button pressed again is no reply; its message with words of their own, before or after, is one.
      if (!onlyTheButtons(words, waitingRoomJoinCopy.message)) await checkAndDecide(person);
      break;
    case "held":
      if ((await checkAndDecide(person)) !== "held") break;
      if (!person.checkingSentAt && (await say(person, waitingRoomCopy.texts.checking)).sent) {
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
  await countWaitingRoom();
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
     ON CONFLICT (org_id, number) DO UPDATE SET profile_name = waiting_room.profile_name RETURNING id::int AS id`,
    [number, profileName],
  );
  const added = await keepTheirs(id, messageId, at, kept);
  await countWaitingRoom();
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
  if (!undecided(person)) return { ok: true };
  if (!(await communityLink())) return refused("no-link");
  await letInAsStaff(person, by);
  await sendLink(person);
  await countWaitingRoom();
  return { ok: true };
}

/**
 * Records that staff member `by` opened a chat with person `id` in their own
 * WhatsApp, to send them the link, and lets them in if they wait to be. Our
 * number sends nothing. Someone rejected, or a stray number, is left as they
 * are. Refused if they've gone.
 */
export async function messagedByStaff(id: number, by: string): Promise<FormResult<"gone">> {
  const person = await personBy("w.id", id);
  if (!person) return refused("gone");
  if (undecided(person)) await letInAsStaff(person, by);
  else if (person.state !== "let-in") return { ok: true };
  await query("UPDATE waiting_room SET messaged_by = $2, messaged_at = $3 WHERE id = $1", [
    id,
    by.toLowerCase(),
    now(),
  ]);
  await logChange(by, "message from own WhatsApp in waiting room", { personId: id });
  await countWaitingRoom();
  return { ok: true };
}

/** Dismisses someone for good, by staff member `by`. Someone decided meanwhile is left as they are. */
export async function dismiss(id: number, by: string): Promise<FormResult<"gone">> {
  const person = await personBy("w.id", id);
  if (!person) return refused("gone");
  const [dismissed] = await query(
    `UPDATE waiting_room SET state = 'dismissed', decided_by = $2, decided_at = $3
     WHERE id = $1 AND state IN ('asked', 'held') RETURNING id`,
    [id, by, now()],
  );
  if (dismissed) await logChange(by, "dismiss from waiting room", { personId: id });
  await countWaitingRoom();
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
  const said = await say(person, toText(doc), by);
  if (!said.sent) return { sent: false, reason: said.reason };
  await query("UPDATE waiting_room SET dealt_by = $2, dealt_at = $3 WHERE id = $1", [id, by.toLowerCase(), now()]);
  await logChange(by, "answer in waiting room", { personId: id, messageId: said.id });
  await countWaitingRoom();
  return { sent: true };
}

/** Marks someone let in, or a stray number, as needing nothing more, by staff member `by`. Refused if they've gone. */
export async function nothingToDo(id: number, by: string): Promise<FormResult<"gone">> {
  const [done] = await query(
    "UPDATE waiting_room SET dealt_by = $2, dealt_at = $3 WHERE id = $1 AND state IN ('let-in', 'stray') RETURNING id",
    [id, by.toLowerCase(), now()],
  );
  if (!done) return refused("gone");
  await logChange(by, "nothing to do in waiting room", { personId: id });
  await countWaitingRoom();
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
  const messages = await query<Omit<ChatMessage, "receipt"> & { personId: number; events: SendEventRow[] | null }>(
    `SELECT m.id::int AS id, m.person_id::int AS "personId", m.at, m.ours, m.kind, m.body, m.sent_by AS "sentBy",
       (SELECT json_agg(json_build_object('kind', e.kind, 'details', e.details) ORDER BY e.at DESC, e.id DESC)
        FROM sends s JOIN send_events e ON e.send_id = s.id WHERE s.waiting_room_message_id = m.id) AS events
     FROM waiting_room_messages m
     WHERE m.person_id = ANY($1::bigint[]) ORDER BY m.id`,
    [ids],
  );
  const byPerson = new Map<number, ChatMessage[]>(ids.map((id) => [id, []]));
  for (const { personId, events, ...message } of messages) {
    byPerson.get(personId)!.push({ ...message, receipt: message.ours ? receiptOf(events ?? []) : null });
  }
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
    messagedBy: row.messagedBy,
    messagedAt: row.messagedAt,
    dealtBy: row.dealtBy,
    toAnswer: row.toAnswer,
    waitsOnThem: row.waitsOnThem,
    answerable: Boolean(row.theirsAt && inWindow(WAITING_ROOM_TEXTS, row.theirsAt)),
    supporterId: row.supporterId,
    messages: byPerson.get(row.id)!,
  }));
}

/**
 * The waiting room as its page's address asks: the tab `show`, held by
 * default; or, for a link to one person (`person`, as the audit log's are),
 * their tab, their row open (`opened`), or for someone gone, the tab asked for.
 */
export async function waitingRoomAt(
  show: string | undefined,
  person: string | undefined,
): Promise<{
  state: WaitingState;
  opened: number | undefined;
  people: WaitingPerson[];
  counts: Record<WaitingState, number>;
}> {
  const opened = rowId(person ?? "");
  const state = (opened !== undefined && (await waitingTabOf(opened))) || waitingStateOf(show);
  return { state, opened, ...(await waitingRoom(state, opened)) };
}

/** The tab person `id` is on, as a link to them opens it; none for someone gone. */
export async function waitingTabOf(id: number): Promise<WaitingState | undefined> {
  const [row] = await query<{ tab: WaitingState }>(`SELECT ${TAB} AS tab FROM waiting_room w WHERE w.id = $1`, [id]);
  return row?.tab;
}

/**
 * Everyone on one tab, newest first (by when they asked, or were decided;
 * those let in who are waiting for staff, by their newest message), with
 * their chats, and person `shown`, though older; and how many are on each.
 */
export async function waitingRoom(
  state: WaitingState,
  shown?: number,
): Promise<{ people: WaitingPerson[]; counts: Record<WaitingState, number> }> {
  const onTab = `${TAB} = $1`;
  const rows = await query<Row & { supporterId: number | null }>(
    `SELECT ${LISTED} WHERE ${onTab}
     ORDER BY CASE WHEN ${TO_ANSWER} OR w.state = 'stray' THEN ${THEIRS_AT} ELSE coalesce(w.decided_at, w.asked_at) END DESC,
       w.id DESC
     LIMIT 100`,
    [state],
  );
  // Someone a link asks for (`shown`), on this tab but older than those listed: after them.
  if (shown !== undefined && !rows.some((row) => row.id === shown)) {
    rows.push(
      ...(await query<Row & { supporterId: number | null }>(`SELECT ${LISTED} WHERE ${onTab} AND w.id = $2`, [
        state,
        shown,
      ])),
    );
  }
  const counted = await query<{ state: WaitingState; n: number }>(
    `SELECT ${TAB} AS state, count(*)::int AS n FROM waiting_room w GROUP BY 1`,
  );
  const counts = { held: 0, "let-in": 0, dismissed: 0, asked: 0, stray: 0 };
  for (const { state: each, n } of counted) counts[each] += n;
  return { people: await withChats(rows), counts };
}
