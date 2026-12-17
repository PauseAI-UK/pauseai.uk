import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { query } from "@/lib/server/db.server";
import { createSession } from "@/lib/accounts/auth.server";
import { watchersOf } from "@/lib/email/watchers.server";
import {
  addRow,
  addRows,
  addStaff,
  addTestLetter,
  addTestPolitician,
  describeWithDatabase,
  useTestDatabase,
} from "@/tests/database";
import { sql } from "@/tests/build";
import { expectForbidden, expectRedirect, requestCookies } from "@/tests/next-headers";
import { campaignDraft, openDraft, publishedLetter } from "@/lib/campaigns/campaign-letters.server";
import { secondSendOf } from "@/lib/campaigns/second-send.server";
import { campaignsCopy } from "./copy";
import {
  deleteCampaignNow,
  discardCampaignLetter,
  newCampaign,
  nothingToDoOnCampaign,
  publishCampaignLetter,
  saveSecondSend,
  saveCampaign,
  saveCampaignLetter,
  setAnswerAndCount,
  setAskStatusOnCampaign,
  watchCampaignNow,
} from "./actions";

vi.mock("next/headers", () => import("@/tests/next-headers"));
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

const JO = "jo@pauseai.uk";
const LETTER = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hello" }] }] };
/** A value that isn't what a component passes, as a request made up could send. */
const madeUp = <T>(value: unknown) => value as T;

/** A form with `fields`, each a value or several. */
function form(fields: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    for (const one of [value].flat()) data.append(name, one);
  }
  return data;
}

describeWithDatabase("the campaign pages' Server Actions", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession(JO));
    await addStaff(JO);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("change nothing without a session", async () => {
    requestCookies.clear();
    for (const attempt of [
      () => newCampaign(form({ title: "Stop", slug: "stop" })),
      () => saveCampaign(form({ slug: "stop", title: "Stop" })),
      () => deleteCampaignNow(form({ slug: "stop" })),
      () => saveCampaignLetter(1, 1, { subject: "x" }),
      () => publishCampaignLetter("support-sobel-bill", 1, 1),
      () => discardCampaignLetter("support-sobel-bill", form({ id: "1" })),
      () => setAnswerAndCount(form({})),
    ]) {
      expect(await expectRedirect(attempt)).toBe("/staff/login");
    }
  });

  describe("writing a campaign's letter", () => {
    const BILL = "support-sobel-bill";
    beforeEach(() =>
      query(
        "UPDATE staff_permissions SET permissions = ARRAY['supporters', 'politicians', 'outreach', 'admin/scheduled-jobs'] WHERE email = $1",
        [JO],
      ),
    );

    it("asks for Supporters", async () => {
      const { id } = await openDraft(BILL, JO, "Dear");
      await query("UPDATE staff_permissions SET permissions = '{}' WHERE email = $1", [JO]);
      for (const attempt of [
        () => saveCampaignLetter(id, 1, { subject: "x" }),
        () => publishCampaignLetter(BILL, id, 1),
        () => discardCampaignLetter(BILL, form({ id: String(id) })),
      ]) {
        await expectForbidden(attempt);
      }
      expect((await campaignDraft(BILL))!.version).toBe(1);
    });

    it("saves the draft's changes by whom; refuses one saved since; throws on what isn't a change, an ID or a version", async () => {
      const { id } = await openDraft(BILL, "sam@pauseai.uk", "Dear");
      expect(await saveCampaignLetter(id, 1, { subject: "Come", body: LETTER })).toEqual({ ok: true, version: 2 });
      expect(await campaignDraft(BILL)).toMatchObject({ subject: "Come", body: LETTER, updatedBy: JO });
      expect(await saveCampaignLetter(id, 1, { subject: "Old" })).toEqual({ ok: false, reason: "conflict" });
      await expect(saveCampaignLetter(id, 2, { dueAt: null })).rejects.toThrow();
      await expect(saveCampaignLetter(madeUp(String(id)), 2, { subject: "x" })).rejects.toThrow();
      await expect(saveCampaignLetter(id, 0, { subject: "x" })).rejects.toThrow();
    });

    it("publishes the draft and goes to the campaign's page; refuses one changed since or with no subject; throws on a campaign not in the code", async () => {
      const { id } = await openDraft(BILL, JO, "Dear");
      expect(await publishCampaignLetter(BILL, id, 2)).toEqual({ ok: false, reason: "conflict" });
      await saveCampaignLetter(id, 1, { subject: "" });
      expect(await publishCampaignLetter(BILL, id, 2)).toEqual({ ok: false, reason: "no-subject" });
      await saveCampaignLetter(id, 2, { subject: "Come" });
      await expect(publishCampaignLetter("pauseai-info-liability", id, 3)).rejects.toThrow();
      expect(await expectRedirect(() => publishCampaignLetter(BILL, id, 3))).toBe(
        `/staff/supporters/campaigns/${BILL}`,
      );
      expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
      expect(await publishedLetter(BILL)).toMatchObject({ id, subject: "Come" });
    });

    it("discards the draft and goes to the campaign's page, as for one gone already; throws on a form without its ID", async () => {
      const { id } = await openDraft(BILL, JO, "Dear");
      expect(await expectRedirect(() => discardCampaignLetter(BILL, form({ id: String(id) })))).toBe(
        `/staff/supporters/campaigns/${BILL}`,
      );
      expect(await campaignDraft(BILL)).toBeUndefined();
      expect(await expectRedirect(() => discardCampaignLetter(BILL, form({ id: String(id) })))).toBe(
        `/staff/supporters/campaigns/${BILL}`,
      );
      await expect(discardCampaignLetter(BILL, form({}))).rejects.toThrow();
      await expect(discardCampaignLetter(madeUp(5), form({ id: String(id) }))).rejects.toThrow();
    });
  });

  describe("a campaign staff make", () => {
    beforeEach(() =>
      query(
        "UPDATE staff_permissions SET permissions = ARRAY['supporters', 'politicians', 'outreach', 'admin/scheduled-jobs'] WHERE email = $1",
        [JO],
      ),
    );

    it("asks for Supporters", async () => {
      await query("UPDATE staff_permissions SET permissions = '{}' WHERE email = $1", [JO]);
      for (const attempt of [
        () => newCampaign(form({ title: "Stop", slug: "stop" })),
        () => saveCampaign(form({ slug: "stop", title: "Stop" })),
        () => deleteCampaignNow(form({ slug: "stop" })),
      ]) {
        await expectForbidden(attempt);
      }
      expect(await query("SELECT slug FROM campaigns WHERE created_by IS NOT NULL")).toEqual([]);
    });

    it("makes one by its slug, title and ask, by whom, and opens its page; refuses no title, or a slug bad or taken", async () => {
      expect(
        await expectRedirect(() =>
          newCampaign(form({ title: " Stop the race ", slug: " Stop-Race ", ask: "frontier-ai-letter" })),
        ),
      ).toBe("/staff/supporters/campaigns/stop-race");
      expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
      expect(await query("SELECT title, ask, created_by FROM campaigns WHERE slug = 'stop-race'")).toEqual([
        { title: "Stop the race", ask: "frontier-ai-letter", created_by: JO },
      ]);
      // A form that sends no ask makes one with none.
      await expectRedirect(() => newCampaign(form({ title: "Stop the race", slug: "stop-race-2" })));
      expect(await query("SELECT ask FROM campaigns WHERE slug = 'stop-race-2'")).toEqual([{ ask: null }]);
      expect(await newCampaign(form({ title: "  ", slug: "x", ask: "" }))).toEqual({ ok: false, reason: "no-title" });
      for (const slug of ["", "stop race", "new", "regulate-letter-pm"])
        expect(await newCampaign(form({ title: "Stop", slug }))).toEqual({ ok: false, reason: "bad-slug" });
      expect(await newCampaign(form({ title: "Stop", slug: "stop-race" }))).toEqual({
        ok: false,
        reason: "slug-taken",
      });
      await expect(newCampaign(form({ title: "Stop", slug: "stop", ask: "no-such-ask" }))).rejects.toThrow();
    });

    it("saves its title and ask and goes back to its page; refuses no title, or one gone; throws without its slug", async () => {
      await expectRedirect(() => newCampaign(form({ title: "Stop", slug: "stop" })));
      expect(await expectRedirect(() => saveCampaign(form({ slug: "stop", title: "Stop it", ask: "" })))).toBe(
        "/staff/supporters/campaigns/stop",
      );
      expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
      expect(await query("SELECT title FROM campaigns WHERE slug = 'stop'")).toEqual([{ title: "Stop it" }]);
      expect(await saveCampaign(form({ slug: "stop", title: "" }))).toEqual({ ok: false, reason: "no-title" });
      expect(await saveCampaign(form({ slug: "regulate-letter-pm", title: "Mine" }))).toEqual({
        ok: false,
        reason: "gone",
      });
      await expect(saveCampaign(form({ title: "Stop" }))).rejects.toThrow();
    });

    it("deletes one and goes to the campaigns page; refuses one gone", async () => {
      await expectRedirect(() => newCampaign(form({ title: "Stop", slug: "stop" })));
      expect(await expectRedirect(() => deleteCampaignNow(form({ slug: "stop" })))).toBe("/staff/supporters/campaigns");
      expect(await query("SELECT slug FROM campaigns WHERE slug = 'stop'")).toEqual([]);
      expect(await deleteCampaignNow(form({ slug: "stop" }))).toEqual({ ok: false, reason: "gone" });
    });
  });
});

describeWithDatabase("Watch on a campaign's page", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession(JO));
    await addStaff(JO);
  });

  it("starts and stops the staff member watching a campaign, with the supporters permission, refusing one gone", async () => {
    const BILL = "support-sobel-bill";
    await expect(watchCampaignNow(form({ slug: BILL, watch: "on" }))).rejects.toThrow();
    await query(
      "UPDATE staff_permissions SET permissions = ARRAY['supporters', 'politicians', 'outreach', 'admin/scheduled-jobs'] WHERE email = $1",
      [JO],
    );
    expect(await watchCampaignNow(form({ slug: BILL, watch: "on" }))).toEqual({ ok: true });
    expect((await watchersOf({ campaign: BILL })).map((watcher) => watcher.email)).toEqual([JO]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await watchCampaignNow(form({ slug: BILL, watch: "off" }))).toEqual({ ok: true });
    expect(await watchersOf({ campaign: BILL })).toEqual([]);
    expect(await watchCampaignNow(form({ slug: "no-such-campaign", watch: "on" }))).toEqual({
      ok: false,
      reason: "gone",
    });
    await expect(watchCampaignNow(form({ watch: "on" }))).rejects.toThrow('without its "slug"');
  });
});

describeWithDatabase("a campaign's replies to check", () => {
  useTestDatabase();

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession(JO));
    await addStaff(JO);
    await query(
      "UPDATE staff_permissions SET permissions = ARRAY['supporters', 'politicians', 'outreach', 'admin/scheduled-jobs'] WHERE email = $1",
      [JO],
    );
  });

  /** An MP's reply to a letter in the regulation campaign, waiting, and the MP. */
  async function replied(): Promise<{ reply: number; politician: number }> {
    const politician = await addTestPolitician({ name: "Amy Able MP", airtableId: "recAmy" });
    const letter = await addTestLetter({ politicianId: politician });
    const { id: reply } = await addRow("letter_replies", {
      letter_id: letter,
      from_address: "office@parliament.uk",
      at: sql("now()"),
      blob_key: "k",
      size: 1,
    });
    return { reply, politician };
  }
  const open = () => query("SELECT kind FROM notifications WHERE ended_at IS NULL");

  it("needs Supporters", async () => {
    await query("UPDATE staff_permissions SET permissions = '{}' WHERE email = $1", [JO]);
    await expect(nothingToDoOnCampaign(form({ replyId: "1" }))).rejects.toThrow();
    await expect(setAskStatusOnCampaign(form({}))).rejects.toThrow();
  });

  it("marks a reply as needing nothing, showing the pages afresh; refuses one dealt with already; throws on a form without its reply", async () => {
    const { reply } = await replied();
    await expect(nothingToDoOnCampaign(form({}))).rejects.toThrow(/"replyId" isn't a row's ID/);
    expect(await nothingToDoOnCampaign(form({ replyId: String(reply) }))).toEqual({ ok: true });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await query("SELECT dealt_by FROM letter_replies")).toEqual([{ dealt_by: JO }]);
    expect(await nothingToDoOnCampaign(form({ replyId: String(reply) }))).toEqual({ ok: false, reason: "gone" });
  });

  it("sets the MP's answer to the campaign's ask, which ends the notification of their replies; refuses one without a note", async () => {
    const { politician } = await replied();
    // Counted by the sweep or a read of Gmail.
    await addRow("notifications", {
      kind: "campaign-replies",
      campaign_slug: "regulate-letter-pm",
      facts: { replies: 1 },
    });
    const answer = { politicianId: String(politician), ask: "frontier-ai-letter", status: "other" };
    expect(await setAskStatusOnCampaign(form({ ...answer, note: " " }))).toEqual({ ok: false, reason: "blank" });
    expect(await open()).toEqual([{ kind: "campaign-replies" }]);
    expect(revalidatePath).not.toHaveBeenCalledWith("/staff", "layout");
    expect(await setAskStatusOnCampaign(form({ ...answer, note: "A party template" }))).toEqual({ ok: true });
    expect(await open()).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });

  it("sets an answer from a politician's page or a mailing's letter, for anyone who can open Politicians, counting the replies waiting again at once: a campaign's and a mailing's it deals with end; refuses one without a note", async () => {
    await query("UPDATE staff_permissions SET permissions = '{politicians/people}' WHERE email = $1", [JO]);
    const { politician } = await replied();
    const { id: mailing } = await addRow("mailings", {
      provider: "gmail",
      title: "Frontier",
      audience: "politicians",
      filter: {},
      created_by: "jo@pauseai.uk",
      state: "sent",
      ask: "frontier-ai-letter",
    });
    const { id: letter } = await addRow("letters", {
      kind: "pauseai",
      notable_person_id: politician,
      sent_at: sql("now()"),
    });
    await addRow("letters_from_pauseai", { id: letter, mailing_id: mailing });
    await addRow("letter_replies", {
      letter_id: letter,
      account: "policy@pauseai.uk",
      from_address: "office@parliament.uk",
      at: sql("now() - interval '1 hour'"),
      blob_key: "m",
      size: 1,
    });
    // Counted by the sweep or a read of Gmail.
    await addRows(
      "notifications",
      { kind: "campaign-replies", campaign_slug: "regulate-letter-pm", mailing_id: null, facts: { replies: 1 } },
      { kind: "mailing-replies", campaign_slug: null, mailing_id: mailing, facts: { replies: 1 } },
    );
    const answer = { politicianId: String(politician), ask: "frontier-ai-letter", status: "other" };
    expect(await setAnswerAndCount(form({ ...answer, note: " " }))).toEqual({ ok: false, reason: "blank" });
    expect(await open()).toHaveLength(2);
    expect(revalidatePath).not.toHaveBeenCalledWith("/staff", "layout");
    expect(await setAnswerAndCount(form({ ...answer, note: "A party template" }))).toEqual({ ok: true });
    expect(await open()).toEqual([]);
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
  });
});

describeWithDatabase("a campaign's second send, as staff set it", () => {
  useTestDatabase();
  const SLUG = "pause-superintelligence";
  const TIME = { day: "2099-01-05", hour: "8", minute: "3" };
  const OPENING = "I wrote to you before Christmas and am writing again.";

  beforeEach(async () => {
    requestCookies.clear();
    revalidatePath.mockClear();
    requestCookies.set("staff_session", await createSession(JO));
    await addStaff(JO, ["supporters"]);
  });

  it("sets it, in London's hours, and goes back to the campaign, logging it; then takes it away", async () => {
    expect(await expectRedirect(() => saveSecondSend(SLUG, form({ ...TIME, opening: OPENING })))).toBe(
      `/staff/supporters/campaigns/${SLUG}`,
    );
    expect(await secondSendOf(SLUG)).toEqual({ at: new Date("2099-01-05T08:03:00Z"), opening: OPENING, counts: {} });
    expect(revalidatePath).toHaveBeenCalledWith("/staff", "layout");
    expect(await expectRedirect(() => saveSecondSend(SLUG, form({ none: "true" })))).toBe(
      `/staff/supporters/campaigns/${SLUG}`,
    );
    expect(await secondSendOf(SLUG)).toEqual({ at: null, opening: null, counts: {} });
    expect(await query("SELECT details FROM audit_log WHERE action = 'set second send' ORDER BY id")).toEqual([
      { details: { slug: SLUG, at: "2099-01-05T08:03:00.000Z", opening: OPENING } },
      { details: { slug: SLUG, at: null, opening: null } },
    ]);
  });

  it("counts its letters by what became of their second send", async () => {
    const politicianId = await addTestPolitician();
    for (const [email, state] of [
      ["a@example.com", "wanted"],
      ["b@example.com", "wanted"],
      ["c@example.com", "declined"],
      ["d@example.com", null],
    ] as const) {
      await addTestLetter({ politicianId, campaign: SLUG, senderEmail: email });
      await query("UPDATE letters_from_supporters SET second_send = $1 WHERE id = (SELECT max(id) FROM letters)", [
        state,
      ]);
    }
    expect((await secondSendOf(SLUG))!.counts).toEqual({ wanted: 2, declined: 1 });
  });

  it("refuses one with no opening line, a time that has passed, and a campaign with none; throws on a time it didn't offer", async () => {
    expect(await saveSecondSend(SLUG, form({ ...TIME, opening: "  " }))).toEqual({ ok: false, reason: "no-opening" });
    expect(await saveSecondSend(SLUG, form({ ...TIME, day: "2020-01-05", opening: OPENING }))).toEqual({
      ok: false,
      reason: "too-soon",
    });
    await expect(saveSecondSend(SLUG, form({ ...TIME, hour: "24", opening: OPENING }))).rejects.toThrow(
      /none the form offers/,
    );
    await addRow("campaigns", { slug: "old-form", title: "An old form", kind: "pauseai-info" });
    for (const slug of ["old-form", "no-such-campaign"]) {
      expect(await saveSecondSend(slug, form({ ...TIME, opening: OPENING }))).toEqual({ ok: false, reason: "gone" });
      expect(await saveSecondSend(slug, form({ none: "true" }))).toEqual({ ok: false, reason: "gone" });
      expect(await secondSendOf(slug)).toBeUndefined();
    }
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("names the campaign over its form", () => {
    expect(campaignsCopy.secondSend.formTitle("Pause superintelligence")).toContain("Pause superintelligence");
  });

  it("changes nothing without a session", async () => {
    requestCookies.clear();
    expect(await expectRedirect(() => saveSecondSend(SLUG, form({ none: "true" })))).toBe("/staff/login");
  });
});
