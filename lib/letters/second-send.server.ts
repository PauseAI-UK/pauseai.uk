import "server-only";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { localeOf, organisationById } from "@/lib/organisations";
import { query } from "@/lib/server/db.server";
import { problem } from "@/lib/server/problems.server";
import { isBlocked, sentBy } from "@/lib/email/email.server";
import { send } from "@/lib/email/sending.server";
import { mailbox } from "@/lib/email/mailbox";
import { sendWithCare } from "@/lib/email/send-with-care.server";
import { checkDoc, toHtml, toText } from "./format";
import { letterEvent } from "./lifecycle.server";
import { letterProblems } from "./copy";
import { mpName, proxyLine } from "./proxies.server";
import { cannotSend, lettersBackend, outgoingLetter, sentMessageId, threading } from "./sending.server";

// A campaign's second send of a supporter's letter (lib/campaigns/second-send.ts):
// once its campaign's time has come, each letter whose writer kept it, and
// whose first send went, goes again from the letters inbox, from the
// supporter's proxy to the MP, as a reply in the first send's thread:
// staff's opening line, then the letter quoted. Then the supporter's copy,
// in their copy's thread, as a reply to all would look. Each is taken to
// send, put back when nothing went, and left for a person to check when it
// may have gone, as the first send and its copy are (./sending.server.ts).

/** The letters whose second send is due: wanted, their campaign's time come, and their first send gone. */
export const DUE = `SELECT s.id::int AS id FROM letters_from_supporters s JOIN letters l USING (id)
  JOIN campaigns c ON c.slug = s.campaign
  WHERE s.second_send = 'wanted' AND c.second_send_at <= now() AND l.status = 'sent'`;

/** The copies of second sends waiting to go to their supporters. */
export const COPIES_DUE = `SELECT s.id::int AS id FROM letters_from_supporters s WHERE s.second_copy_state = 'queued'`;

/** What a second send says, as text and HTML: staff's opening line, a paragraph to each blank line, then the letter quoted. */
async function secondSendBody(id: number, letter: NonNullable<Awaited<ReturnType<typeof outgoingLetter>>>) {
  const [{ opening, written, orgId }] = await query<{ opening: string; written: Date; orgId: number }>(
    `SELECT c.second_send_opening AS opening, l.created_at AS written, l.org_id::int AS "orgId"
     FROM letters_from_supporters s JOIN letters l USING (id) JOIN campaigns c ON c.slug = s.campaign WHERE s.id = $1`,
    [id],
  );
  const doc = checkDoc(letter.letter)!;
  // The day the letter was written, as the organisation's country writes it, in its time zone.
  const organisation = organisationById(orgId);
  const date = written.toLocaleDateString(localeOf(organisation), {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: organisation.timeZone,
  });
  const quoteLine = copy.secondSendQuote(date, letter.senderName);
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const paragraphs = opening.split(/\n\s*\n/).map((paragraph) => paragraph.trim());
  const quoted = toText(doc)
    .split("\n")
    .map((line) => (line ? `> ${line}` : ">"))
    .join("\n");
  return {
    text: `${paragraphs.join("\n\n")}\n\n${quoteLine}\n\n${quoted}`,
    html: `${paragraphs.map((paragraph) => `<p>${escape(paragraph).replace(/\n/g, "<br>")}</p>`).join("")}<p>${escape(quoteLine)}</p><blockquote style="margin:0 0 0 0.8ex;border-left:1px solid #cccccc;padding-left:1ex">${toHtml(doc)}</blockquote>`,
  };
}

/** Puts a second send back, to go next run: it's wanted again. */
async function putBack(id: number): Promise<false> {
  await query("UPDATE letters_from_supporters SET second_send = 'wanted' WHERE id = $1 AND second_send = 'sending'", [
    id,
  ]);
  return false;
}

/**
 * Sends a letter's second send, then the supporter's copy of it. Takes it
 * first, so a run that's sending it too doesn't. One whose MP's address is
 * missing or blocked, or that the letters inbox has no room for with its
 * copy, is put back. Says whether it went.
 */
export async function sendSecondSend(id: number): Promise<boolean> {
  const [taken] = await query(
    `UPDATE letters_from_supporters SET second_send = 'sending', second_send_taken_at = now()
     WHERE id = $1 AND second_send = 'wanted' RETURNING id`,
    [id],
  );
  if (!taken) return false;
  const letter = (await outgoingLetter(id))!;
  const to = letter.mpEmail;
  if (!to || (await isBlocked(to)) || (await cannotSend(2))) return putBack(id);
  const from = proxyLine(letter.senderName, letter.supporterTag);
  const result = await sendWithCare<object, false>({
    problems: {
      notSentYet: letterProblems.secondNotSentYet({ letter: id }),
      sentUnrecorded: letterProblems.secondSentUnrecorded({ letter: id }),
      mayHaveGone: letterProblems.secondMayHaveGone({ letter: id }),
    },
    send: async () => {
      const body = await secondSendBody(id, letter);
      const sent = await send(
        {
          From: from,
          To: mailbox(mpName(letter.mpName), to),
          Subject: `Re: ${letter.subject}`,
          TextBody: body.text,
          HtmlBody: body.html,
          Headers: threading(await sentMessageId(id, "letter")),
        },
        "second-send",
        id,
        { backend: lettersBackend() },
      );
      if (sent.sent) return { went: { from, to, messageId: sent.messageId, ...sentBy(sent.backend) } };
      switch (sent.why) {
        // Nothing went: back to go next run, which waits while the address is blocked.
        case "blocked":
        case "refused":
        case "later":
          return { unsent: await putBack(id) };
        case "may-have-gone":
          return { mayHaveGone: false };
      }
    },
    // It went: its copy is queued with it. One that can't be marked sent is left sending, for a run to mark uncertain.
    record: async (went) => {
      await query(
        "UPDATE letters_from_supporters SET second_send = 'sent', second_copy_state = 'queued' WHERE id = $1",
        [id],
      );
      await letterEvent(id, "second_sent", went);
    },
    putBack: () => putBack(id),
  });
  if (result === false) return false;
  if (result.recorded) await sendSecondCopy(id);
  return true;
}

/**
 * Sends the supporter their copy of a second send that has gone, from
 * their proxy to them, with Reply-To their MP's proxy, in the thread of
 * their copy of the letter. Held while their address is blocked; left
 * queued while the letters inbox can't send.
 */
export async function sendSecondCopy(id: number): Promise<void> {
  const [taken] = await query(
    `UPDATE letters_from_supporters SET second_copy_state = 'sending', second_copy_taken_at = now()
     WHERE id = $1 AND second_copy_state = 'queued' RETURNING id`,
    [id],
  );
  if (!taken) return;
  const state = (copyState: string) =>
    query("UPDATE letters_from_supporters SET second_copy_state = $2 WHERE id = $1", [id, copyState]);
  const letter = (await outgoingLetter(id))!;
  if (await isBlocked(letter.senderEmail)) {
    await state("held");
    await letterEvent(id, "second_copy_held", { to: letter.senderEmail, reason: "blocked" });
    return;
  }
  if (await cannotSend(1)) {
    await state("queued");
    return;
  }
  await sendWithCare({
    problems: {
      notSentYet: letterProblems.secondCopyNotSentYet({ letter: id }),
      sentUnrecorded: letterProblems.secondCopySentUnrecorded({ letter: id }),
      mayHaveGone: letterProblems.secondCopyMayHaveGone({ letter: id }),
    },
    send: async () => {
      const body = await secondSendBody(id, letter);
      const line = copy.secondSendCopy(mpName(letter.mpName));
      const from = proxyLine(letter.senderName, letter.supporterTag);
      const replyTo = proxyLine(mpName(letter.mpName), letter.mpTag);
      const sent = await send(
        {
          From: from,
          To: mailbox(letter.senderName, letter.senderEmail),
          ReplyTo: replyTo,
          Subject: `Re: ${letter.subject}`,
          TextBody: `${line}\n—\n\n${body.text}`,
          HtmlBody: `<p style="color:#666666"><em>${line.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</em></p><hr style="border:0;border-top:1px solid #dddddd">${body.html}`,
          Headers: threading(await sentMessageId(id, "letter-copy")),
        },
        "second-send-copy",
        id,
        { backend: lettersBackend() },
      );
      if (sent.sent) {
        return { went: { from, to: letter.senderEmail, replyTo, messageId: sent.messageId, ...sentBy(sent.backend) } };
      }
      switch (sent.why) {
        case "blocked":
        case "refused":
        case "later":
          await state("queued");
          return { unsent: undefined };
        case "may-have-gone":
          return { mayHaveGone: undefined };
      }
    },
    record: async (went) => {
      await state("sent");
      await letterEvent(id, "second_copy_sent", went);
    },
    putBack: async () => void (await state("queued")),
  });
}

/**
 * Marks as uncertain each second send, and each copy of one, that a run
 * took to send and left sending a while, as it may have gone, or not: a
 * person checks, as sending it again could send it twice. Each is a
 * problem of the run. Says how many it marked.
 */
export async function uncertainSecondSends(): Promise<number> {
  const sends = await query<{ id: number; to: string | null }>(
    `UPDATE letters_from_supporters s SET second_send = 'uncertain' FROM letters l JOIN notable_people n ON n.id = l.notable_person_id
     WHERE l.id = s.id AND s.second_send = 'sending' AND s.second_send_taken_at < now() - interval '15 minutes'
     RETURNING s.id::int AS id, n.email AS to`,
  );
  for (const { id, to } of sends) {
    await letterEvent(id, "second_uncertain", { to });
    problem(letterProblems.secondUncertain({ letter: id }));
  }
  const copies = await query<{ id: number; to: string }>(
    `UPDATE letters_from_supporters s SET second_copy_state = 'uncertain' FROM form_entries f
     WHERE f.id = s.entry_id AND s.second_copy_state = 'sending' AND s.second_copy_taken_at < now() - interval '15 minutes'
     RETURNING s.id::int AS id, f.email AS to`,
  );
  for (const { id, to } of copies) {
    await letterEvent(id, "second_copy_uncertain", { to });
    problem(letterProblems.secondCopyUncertain({ letter: id }));
  }
  return sends.length + copies.length;
}
