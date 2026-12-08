import "server-only";
import { onParliamentDomain, politiciansOf } from "@/lib/letters/one-off";
import type { ThreadMessages, ThreadStep } from "./threads";
import { isMachineReply } from "@/lib/email-parsing/subjects";
import { query } from "@/lib/server/db.server";
import { AUTO_REPLY } from "./email-counts.server";
import { politicianBook } from "@/lib/letters/book.server";

type Message = { id: number; at: Date; name: string; address: string; fromUs: boolean };

/**
 * What the database knows of a politician's messages, for their page: a
 * letter's replies are theirs unless ours or the supporter's, and a one-off
 * message theirs only from their own address or a parliament's. A
 * supporter's name and words show only in the Supporters section, so on a
 * supporter's letter the supporter's messages are steps with no name, a
 * reply is named only off their office's address, and the letter's subject
 * is left out: only PauseAI's letters have theirs. How many emails went each way is on the politician's own
 * row, counted in SQL from the same messages (politician-email-counts.ts).
 */
export async function politicianMessages(id: number): Promise<ThreadMessages> {
  const [replies, oneOffs, book, subjects] = await Promise.all([
    query<Message & { fromSupporter: boolean; supporterLetter: boolean; auto: boolean }>(
      `SELECT r.letter_id::int AS id, r.at, r.from_name AS name, r.from_address AS address, r.from_us AS "fromUs",
         r.from_supporter AS "fromSupporter", l.kind = 'supporter' AS "supporterLetter",
         ${AUTO_REPLY} AS auto
       FROM letter_replies r JOIN letters l ON l.id = r.letter_id
       WHERE l.notable_person_id = $1 ORDER BY r.at, r.id`,
      [id],
    ),
    query<Message & { subject: string }>(
      `SELECT m.thread_id::int AS id, m.at, m.from_name AS name, m.from_address AS address, m.from_us AS "fromUs", m.subject
       FROM one_off_messages m JOIN one_off_thread_people tp ON tp.thread_id = m.thread_id
       WHERE tp.notable_person_id = $1 ORDER BY m.at, m.id`,
      [id],
    ),
    politicianBook(),
    query<{ id: number; subject: string }>(
      `SELECT l.id::int AS id, coalesce(m.subject, '') AS subject
       FROM letters l JOIN letters_from_pauseai p ON p.id = l.id JOIN mailings m ON m.id = p.mailing_id
       WHERE l.notable_person_id = $1`,
      [id],
    ),
  ]);
  const office = (address: string) => politiciansOf(book, address).includes(id) || onParliamentDomain(address);
  const named = (message: Message) => message.name || message.address;
  const messages: ThreadMessages = {
    letters: {},
    oneOffs: {},
    subjects: Object.fromEntries(subjects.map((letter) => [letter.id, letter.subject])),
  };
  const add = (to: Record<number, ThreadStep[]>, at: number, step: ThreadStep) => {
    (to[at] ??= []).push(step);
  };
  for (const reply of replies) {
    const { fromUs, fromSupporter, supporterLetter, auto } = reply;
    const { at } = reply;
    if (fromUs) add(messages.letters, reply.id, { at, who: "us", name: null, auto: false });
    else if (fromSupporter) add(messages.letters, reply.id, { at, who: "supporter", name: null, auto: false });
    else {
      const name = !supporterLetter || office(reply.address) ? reply.name || null : null;
      add(messages.letters, reply.id, { at, who: "them", name, auto });
    }
  }
  for (const message of oneOffs) {
    const { at } = message;
    if (message.fromUs) add(messages.oneOffs, message.id, { at, who: "us", name: null, auto: false });
    else {
      add(messages.oneOffs, message.id, {
        at,
        who: office(message.address) ? "them" : "other",
        name: named(message),
        auto: isMachineReply(() => undefined, message.subject),
      });
    }
  }
  return messages;
}
