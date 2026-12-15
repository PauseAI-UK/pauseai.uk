import { expect, it, vi } from "vitest";
import { addTestLetter, addTestMp, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { query, transaction } from "@/lib/server/db.server";
import { defineProblems } from "@/lib/problems";
import { inRun } from "@/lib/server/run-store.server";
import type { ChannelResult, DidNotGo, MailingChannel } from "./channels.server";
import { letterEvent, sendLetterVia, transition, transitionReading } from "./lifecycle.server";
import { sql } from "@/lib/server/sql.server";

const posting = defineProblems("posting", {
  notSentYet: "It never went",
  sentUnrecorded: "It went, unrecorded",
  mayHaveGone: "It may have gone",
});
/** A letter's three problems of sending, as sendLetterVia is given them. */
const SEND_PROBLEMS = {
  notSentYet: posting.notSentYet(),
  sentUnrecorded: posting.sentUnrecorded(),
  mayHaveGone: posting.mayHaveGone(),
};

const letter = async (id: number) =>
  (
    await query<{ status: string; taken: boolean; sent: boolean }>(
      `SELECT status, taken_at IS NOT NULL AS taken, sent_at IS NOT NULL AS sent FROM letters WHERE id = $1`,
      [id],
    )
  )[0];
const events = async (id: number) =>
  query<{ status: string; details: object }>(
    "SELECT status, details FROM letter_events WHERE letter_id = $1 ORDER BY id",
    [id],
  );

describeWithDatabase("a letter's transitions", () => {
  useTestDatabase();

  it("moves a letter in a status it's allowed from, stamping the time and logging its event", async () => {
    const id = await addTestLetter({ politicianId: await addTestMp(), status: "queued", sentAt: null });
    expect(await transition(id, ["queued"], "sending", { stamp: "taken_at" })).toEqual([id]);
    expect(await letter(id)).toEqual({ status: "sending", taken: true, sent: false });
    expect(await events(id)).toEqual([]);
    await transition(id, ["sending"], "sent", { event: "sent", details: { to: "mp@example.com" }, stamp: "sent_at" });
    expect(await letter(id)).toEqual({ status: "sent", taken: true, sent: true });
    expect(await events(id)).toEqual([{ status: "sent", details: { to: "mp@example.com" } }]);
  });

  it("leaves a letter in any other status as it is, logging nothing", async () => {
    const id = await addTestLetter({ politicianId: await addTestMp(), status: "sent" });
    expect(await transition(id, ["queued"], "sending", { event: "queued" })).toEqual([]);
    expect((await letter(id)).status).toBe("sent");
    expect(await events(id)).toEqual([]);
  });

  it("moves the letters a query selects, in a transaction, each with its own event", async () => {
    const mp = await addTestMp();
    const [one, two, sent] = [
      await addTestLetter({ politicianId: mp, status: "queued" }),
      await addTestLetter({ politicianId: mp, status: "queued" }),
      await addTestLetter({ politicianId: mp, status: "sent" }),
    ];
    const moved = await transaction((db) =>
      transition(
        sql`SELECT id FROM letters WHERE notable_person_id = ${mp}`,
        ["queued"],
        "not_sent",
        { event: "failed" },
        db,
      ),
    );
    expect(moved).toEqual([one, two]);
    expect((await events(one))[0]).toEqual({ status: "failed", details: {} });
    expect(await events(sent)).toEqual([]);
  });

  it("reads the letters it moves in the same statement, as they were before", async () => {
    const id = await addTestLetter({ politicianId: await addTestMp(), status: "queued", sentAt: null });
    const read = sql`SELECT moved.id::int AS id, l.status AS was FROM moved JOIN letters l USING (id)`;
    expect(await transitionReading(id, ["queued"], "sending", { stamp: "taken_at" }, read)).toEqual([
      { id, was: "queued" },
    ]);
    expect(await letter(id)).toEqual({ status: "sending", taken: true, sent: false });
  });

  it("moves nothing, logging nothing, when reading the letters it moves fails", async () => {
    const id = await addTestLetter({ politicianId: await addTestMp(), status: "queued", sentAt: null });
    const failing = sql`SELECT 1 / 0 FROM moved`;
    await expect(transitionReading(id, ["queued"], "sending", { event: "queued" }, failing)).rejects.toThrow(
      "division by zero",
    );
    expect(await letter(id)).toEqual({ status: "queued", taken: false, sent: false });
    expect(await events(id)).toEqual([]);
  });

  it("logs an event that doesn't change the status", async () => {
    const id = await addTestLetter({ politicianId: await addTestMp() });
    await letterEvent(id, "notice", { notice: "bounced" });
    await letterEvent(id, "copy_sent");
    expect(await events(id)).toEqual([
      { status: "notice", details: { notice: "bounced" } },
      { status: "copy_sent", details: {} },
    ]);
  });

  it("never puts back a letter that went, whatever fails afterwards, as that would send it twice", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await addTestLetter({ politicianId: await addTestMp(), status: "sending", sentAt: null });
    const sent: string[] = [];
    const channel = {
      send: async (message: { subject: string }) => {
        sent.push(message.subject);
        return { sent: true as const, id: "m1" };
      },
    } as unknown as MailingChannel;
    const putBack = vi.fn(async () => "put back" as const);
    const outcome = await inRun(async (run) => ({
      result: await sendLetterVia(channel, {
        id,
        problems: SEND_PROBLEMS,
        putBack,
        mayHaveGone: () => "may have gone" as const,
        read: async () => ({
          purpose: "letter" as const,
          held: async () => undefined,
          message: async () => ({ subject: "Hello" }) as never,
          // What its event records can't be worked out: it has gone all the same.
          sentDetails: () => {
            throw new Error("no details");
          },
          unsent: async () => "unsent" as const,
        }),
      }),
      problems: run.problems,
    }));
    expect(sent).toEqual(["Hello"]);
    expect(outcome.result).toEqual({ sent: true, recorded: false });
    expect(outcome.problems).toEqual([{ ...SEND_PROBLEMS.sentUnrecorded, said: "no details" }]);
    expect(putBack).not.toHaveBeenCalled();
    expect((await letter(id)).status).toBe("sending");
  });

  it("leaves a letter sending, reporting it, when its channel says it may have gone, and asks only of one that didn't what to do", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await addTestLetter({ politicianId: await addTestMp(), status: "sending", sentAt: null });
    const putBack = vi.fn(async () => "put back");
    const unsent = vi.fn(async ({ why }: DidNotGo) => `unsent, ${why}`);
    const sending = (result: ChannelResult) =>
      inRun(async (run) => ({
        result: await sendLetterVia({ send: async () => result } as unknown as MailingChannel, {
          id,
          problems: SEND_PROBLEMS,
          putBack,
          mayHaveGone: () => "may have gone",
          read: async () => ({
            purpose: "letter" as const,
            held: async () => undefined,
            message: async () => ({ subject: "Hello" }) as never,
            sentDetails: () => ({}),
            unsent,
          }),
        }),
        problems: run.problems,
      }));
    expect(await sending({ sent: false, why: "may-have-gone" })).toEqual({
      result: "may have gone",
      problems: [SEND_PROBLEMS.mayHaveGone],
    });
    expect(unsent).not.toHaveBeenCalled();
    expect(putBack).not.toHaveBeenCalled();
    expect((await letter(id)).status).toBe("sending");
    expect(await sending({ sent: false, why: "blocked" })).toEqual({ result: "unsent, blocked", problems: [] });
  });
});
