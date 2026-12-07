import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LETTERS_INBOX } from "./fixture-env.mjs";
import { historyIdNow } from "./inbox-clock";
import {
  deliverToGmail,
  deliverToLettersInbox,
  emptyLettersInbox,
  labelNames,
  lettersMailbox,
  mailboxOf,
  resetLettersInbox,
} from "./letters-inbox";
import { fixtureResponse } from "./outside-services";

const gmail = (path: string, init: RequestInit = {}, scope?: string, account = LETTERS_INBOX) =>
  fixtureResponse(
    `https://gmail.googleapis.com/gmail/v1/users/me${path}`,
    { ...init, headers: { authorization: `Bearer fixture-access:${account}` } },
    scope,
  )!;
const send = (raw: string, scope?: string, account?: string) =>
  gmail(
    "/messages/send",
    { method: "POST", body: JSON.stringify({ raw: Buffer.from(raw).toString("base64url") }) },
    scope,
    account,
  );

beforeEach(() => resetLettersInbox());

it("gives a message the same ID whatever its worker has sent before it", () => {
  const idOf = (number: number) => {
    resetLettersInbox();
    deliverToLettersInbox(`Message-ID: <test-${number}@parliament.example>\r\n\r\nBody`);
    return lettersMailbox().messages[0].id;
  };
  expect(idOf(1)).toBe(idOf(99));
});
afterEach(() => vi.unstubAllEnvs());

describe("the fake letters inbox", () => {
  it("keeps what's sent to its addresses, under the ID it went with, and serves its history from where a read got to", async () => {
    expect(await gmail("/profile").json()).toEqual({ emailAddress: LETTERS_INBOX, historyId: "1000" });
    const [local, domain] = LETTERS_INBOX.split("@");
    // To someone else: not kept.
    await send("To: jane@example.com\r\nSubject: Letter\r\n\r\nHi");
    const { id } = await send(
      `To: "MP" <${local}+mp@${domain}>\r\nBcc: jane@example.com\r\nSubject: Copy\r\n\r\nHi`,
    ).json();
    await send(`To: jane@example.com\r\nCc: ${LETTERS_INBOX}\r\nSubject: Cc\r\n\r\nHi`);
    // Another account's mail to it isn't the letters inbox's own: it's delivered from outside, in a test.
    await send(`To: ${LETTERS_INBOX}\r\nSubject: From Jo\r\n\r\nHi`, undefined, "jo@pauseai.uk");
    // What it sent is kept, in Sent, and what it sent to itself in the Inbox too.
    const kept = lettersMailbox().messages;
    expect(kept).toHaveLength(3);
    expect(kept[1].id).toBe(id);
    expect(kept.map(labelNames)).toEqual([["SENT"], ["INBOX", "SENT", "UNREAD"], ["INBOX", "SENT", "UNREAD"]]);
    const [, second, third] = kept.map((m) => String(m.historyId));
    expect(Number(second)).toBeGreaterThan(historyIdNow() - 60_000_000);
    expect(await gmail(`/history?startHistoryId=${second}`).json()).toEqual({
      historyId: third,
      history: [{ id: third, messagesAdded: [{ message: { id: kept[2].id } }] }],
    });
    expect(await gmail(`/history?startHistoryId=${third}`).json()).toEqual({ historyId: third });
  });

  it("keeps one message under an ID: the newest sent with it, as a flow run again on one server sends its letter again", async () => {
    const [local, domain] = LETTERS_INBOX.split("@");
    const letter = (messageId: string) =>
      `Message-ID: <${messageId}>\r\nTo: ${local}+mp@${domain}\r\nSubject: Letter\r\n\r\nHi`;
    const { id } = await send(letter("00000000-0000-4000-8000-000000000001@pauseai.uk")).json();
    expect((await send(letter("00000000-0000-4000-8000-000000000002@pauseai.uk")).json()).id).toBe(id);
    expect(lettersMailbox().messages.map((m) => m.id)).toEqual([id]);
    const headers = await gmail(`/messages/${id}?format=metadata&metadataHeaders=Message-ID`).json();
    expect(headers).toMatchObject({
      payload: { headers: [{ name: "Message-ID", value: "<00000000-0000-4000-8000-000000000002@pauseai.uk>" }] },
    });
  });

  it("serves a message's headers asked for, and whole; labels it, makes labels, and trashes it", async () => {
    deliverToLettersInbox("From: a@example.org\r\nSubject: Hi\r\nDate: Fri, 16 Oct 2026 12:00:00 +0000\r\n\r\nBody");
    deliverToLettersInbox("From: b@example.org", { spam: true });
    const [first, second] = lettersMailbox().messages;
    expect(await gmail(`/messages/${first.id}?format=metadata&metadataHeaders=Subject`).json()).toEqual({
      id: first.id,
      threadId: first.id,
      labelIds: ["INBOX", "UNREAD"],
      internalDate: String(Date.parse("2026-10-16T12:00:00Z")),
      payload: { headers: [{ name: "Subject", value: "Hi" }] },
    });
    expect(await gmail(`/messages/${second.id}?format=metadata`).json()).toMatchObject({
      labelIds: ["SPAM", "UNREAD"],
      internalDate: "0",
      payload: { headers: [] },
    });
    const raw = (await gmail(`/messages/${second.id}?format=raw`).json()) as { raw: string };
    expect(Buffer.from(raw.raw, "base64url").toString()).toBe("From: b@example.org");
    expect(await gmail("/labels").json()).toEqual({ labels: [{ id: "INBOX", name: "INBOX", type: "system" }] });
    const label = await gmail("/labels", { method: "POST", body: JSON.stringify({ name: "Relayed" }) }).json();
    expect(label).toEqual({ id: "Label_1", name: "Relayed" });
    expect((await gmail("/labels").json()).labels).toContainEqual({ id: "Label_1", name: "Relayed", type: "user" });
    await gmail(`/messages/${first.id}/modify`, {
      method: "POST",
      body: JSON.stringify({ addLabelIds: ["Label_1"], removeLabelIds: ["INBOX", "UNREAD"] }),
    });
    await gmail(`/messages/${second.id}/modify`, { method: "POST", body: "{}" });
    expect(labelNames(first)).toEqual(["Relayed"]);
    await gmail(`/messages/${first.id}/trash`, { method: "POST" });
    expect(labelNames(first)).toEqual(["Relayed", "TRASH"]);
    // What it doesn't have, the fake for every account answers.
    expect(gmail("/messages/nothing").status).toBe(404);
    expect(await gmail("/messages?q=x").json()).toEqual({ resultSizeEstimate: 0 });
  });

  it("keeps a mailbox for each flow, and picks up mail a flow writes for it, in Spam if it says so", async () => {
    const dir = mkdtempSync(join(tmpdir(), "letters-inbox-"));
    try {
      vi.stubEnv("LETTERS_INBOX_DIR", dir);
      deliverToLettersInbox("Subject: One", { scope: "flow_a" });
      deliverToLettersInbox("Subject: Two", { scope: "flow_a", spam: true });
      expect(lettersMailbox("flow_b").messages).toEqual([]);
      expect(lettersMailbox("flow_a").messages.map((m) => [m.raw, [...m.labels]])).toEqual([
        ["Subject: One", ["INBOX", "UNREAD"]],
        ["Subject: Two", ["SPAM", "UNREAD"]],
      ]);
      // Each file once.
      expect(lettersMailbox("flow_a").messages).toHaveLength(2);
      expect(await gmail("/profile", {}, "flow_a").json()).toMatchObject({
        historyId: String(lettersMailbox("flow_a").messages[1].historyId),
      });
      // A flow run again, on a database of the same name, starts with its mailbox empty.
      emptyLettersInbox("flow_a", dir);
      deliverToLettersInbox("Subject: Three", { scope: "flow_a" });
      expect(lettersMailbox("flow_a").messages.map((m) => m.raw)).toEqual(["Subject: Three"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps a mailbox for any other account a test delivers to, served as the letters inbox's is", async () => {
    const dir = mkdtempSync(join(tmpdir(), "gmail-"));
    try {
      vi.stubEnv("LETTERS_INBOX_DIR", dir);
      deliverToGmail("Jo@pauseai.uk", "Subject: To Jo", { scope: "flow_c" });
      deliverToLettersInbox("Subject: To the letters inbox", { scope: "flow_c" });
      expect(mailboxOf("flow_c", "jo@pauseai.uk").messages.map((m) => m.raw)).toEqual(["Subject: To Jo"]);
      expect(lettersMailbox("flow_c").messages.map((m) => m.raw)).toEqual(["Subject: To the letters inbox"]);
      const jo = await gmail("/history?startHistoryId=1000", {}, "flow_c", "jo@pauseai.uk").json();
      expect(jo.history).toHaveLength(1);
      // Each message is a thread of its own.
      const [{ id }] = mailboxOf("flow_c", "jo@pauseai.uk").messages;
      expect(await gmail(`/threads/${id}`, {}, "flow_c", "jo@pauseai.uk").json()).toEqual({ id, messages: [{ id }] });
      expect(await gmail("/profile", {}, "flow_c", "jo@pauseai.uk").json()).toMatchObject({
        historyId: String(mailboxOf("flow_c", "jo@pauseai.uk").messages[0].historyId),
      });
      // Emptied with the rest of the flow's.
      emptyLettersInbox("flow_c", dir);
      expect(mailboxOf("flow_c", "jo@pauseai.uk").messages).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    // Without a folder, straight into this process's mailbox.
    deliverToGmail("sam@pauseai.uk", "Subject: To Sam", { scope: "flow_d", dir: undefined });
    expect(mailboxOf("flow_d", "sam@pauseai.uk").messages.map((m) => m.raw)).toEqual(["Subject: To Sam"]);
  });

  it("knows no letters inbox where LETTERS_INBOX isn't set", async () => {
    vi.stubEnv("LETTERS_INBOX", "");
    await send(`To: ${LETTERS_INBOX}\r\n\r\nHi`, undefined, LETTERS_INBOX);
    expect(lettersMailbox().messages).toEqual([]);
  });
});
