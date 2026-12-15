import { FIRST_PROVIDER } from "@/lib/providers";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import { afterEach, expect, it, vi } from "vitest";
import { notifications } from "@/tests/notifications";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { addTemplate, EVENT_WORDS, variantsOf } from "@/tests/broadcast-fixtures";
import { notify, sweepNotifications, type OpenNotification } from "@/lib/email/notify.server";
import { query } from "@/lib/server/db.server";
import { staffTime } from "@/lib/staff-time";
import { fieldWords, finishAt, registeredFor, rejectionWords, templateWords, waitEndsAt } from "./broadcasts";
import { exampleCampaigns } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/campaigns.examples";
import {
  broadcastGaveUp,
  broadcastWaiting,
  templateApproved,
  templateQuality,
  templateRejected,
  templateStopped,
  templateSubmitted,
  whatsAppAlert,
} from "./broadcast-notifications.server";
import { broadcastsCopy } from "./copy";

afterEach(() => vi.unstubAllEnvs());

const words = broadcastsCopy.notifications;
const DUE = new Date("2026-11-02T09:00:00Z");
const SINCE = new Date("2026-11-02T10:00:00Z");
const SAID = templateWords(EVENT_WORDS, fieldWords(exampleCampaigns));

/** An open notification about mailing `mailingId` or template `templateId`, with `facts`, as a kind's code reads it. */
const open = (about: { mailingId?: number; templateId?: number }, facts: OpenNotification["facts"] = {}) => ({
  id: 1,
  blockedAddress: null,
  mailingId: about.mailingId ?? null,
  lumaEventId: null,
  gmailAccount: null,
  templateId: about.templateId ?? null,
  errorId: null,
  campaignSlug: null,
  conferenceId: null,
  facts,
});

/** A broadcast called "March day", by `channel`, in `state`, with `more` columns set as they're kept: its ID. */
async function broadcast(
  more: Record<string, unknown> = {},
  { channel = "email", state = "scheduled" }: { channel?: "email" | "text"; state?: string } = {},
): Promise<number> {
  const { id } = await addRow("mailings", {
    provider: FIRST_PROVIDER[channel],
    title: "March day",
    channel,
    topic: "newsletter",
    filter: {},
    body: {},
    created_by: "jo@pauseai.uk",
    state,
    due_at: DUE,
    sent_from: "hello@pauseai.uk",
    from_name: "PauseAI UK",
  });
  const columns = Object.keys(more);
  if (columns.length) {
    const set = columns.map((column, i) => `${column} = $${i + 2}`).join(", ");
    await query(`UPDATE mailings SET ${set} WHERE id = $1`, [id, ...Object.values(more)]);
  }
  return id;
}

/** A text on template `template`, in `state`: its ID. */
const textOn = (template: number, state = "draft") => broadcast({ template_id: template }, { channel: "text", state });

/** The kinds open, by what each is about. */
const opened = async () =>
  query<{ kind: string; mailing: number | null; template: number | null }>(
    `SELECT kind, mailing_id::int AS mailing, template_id::int AS template FROM notifications
     WHERE ended_at IS NULL ORDER BY id`,
  );

describeWithDatabase("a broadcast's and a template's notifications", () => {
  useTestDatabase();

  it("says why a broadcast waits, and when it stops, for each reason", async () => {
    const civicrm = await broadcast({ waiting_since: SINCE, wait_reason: "civicrm", wait_said: "Down" });
    const pull = await broadcast({ waiting_since: SINCE, wait_reason: "pull" });
    const approval = await broadcast(
      { waiting_since: SINCE, wait_reason: "approval", finish_minutes: 120 },
      { channel: "text" },
    );
    const stops = (finishMinutes: number | null, reason: "civicrm" | "pull" | "approval") =>
      staffTime(
        reason === "approval"
          ? finishAt({ dueAt: DUE, finishMinutes })
          : waitEndsAt(SINCE, { dueAt: DUE, finishMinutes, endsAt: null, afterDays: null }),
        PAUSEAI_UK_ORGANISATION,
      );
    for (const [id, reason, said] of [
      [civicrm, "civicrm", "Down"],
      [pull, "pull", null],
    ] as const) {
      const found = (await broadcastWaiting.look(open({ mailingId: id })))!;
      expect(broadcastWaiting.words(found, {}, PAUSEAI_UK_ORGANISATION)).toEqual({
        title: words.broadcastWaiting.title("March day"),
        detail: words.broadcastWaiting.detail("March day", reason),
        action: words.seeBroadcast,
        href: `/staff/supporters/broadcasts/${id}`,
        extra: words.broadcastWaiting.extra(reason, said, stops(null, reason)),
      });
    }
    const found = (await broadcastWaiting.look(open({ mailingId: approval })))!;
    expect(broadcastWaiting.words(found, {}, PAUSEAI_UK_ORGANISATION)?.extra).toEqual(
      words.broadcastWaiting.extra("approval", null, stops(120, "approval")),
    );
  });

  it("says a broadcast is held back, since when, and what its sender said, or nothing", async () => {
    const told = await broadcast({ held_back_told: true, held_back_since: SINCE }, { state: "sending" });
    // Waiting for a reason that isn't CiviCRM's or WhatsApp's approval, it's held back as far as staff can tell.
    const limited = await broadcast({ waiting_since: SINCE, wait_reason: "limit" }, { channel: "text" });
    const one = (await broadcastWaiting.look(open({ mailingId: told })))!;
    expect(broadcastWaiting.words(one, { said: "Rate limit hit" }, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.broadcastHeldBack.title("March day"),
      detail: words.broadcastHeldBack.detail(
        "March day",
        "Postmark",
        staffTime(SINCE, PAUSEAI_UK_ORGANISATION),
        "Rate limit hit",
      ),
      action: words.seeBroadcast,
      href: `/staff/supporters/broadcasts/${told}`,
      extra: words.broadcastHeldBack.extra(
        staffTime(finishAt({ dueAt: DUE, finishMinutes: null }), PAUSEAI_UK_ORGANISATION),
      ),
    });
    const other = (await broadcastWaiting.look(open({ mailingId: limited })))!;
    expect(broadcastWaiting.words(other, {}, PAUSEAI_UK_ORGANISATION)?.detail).toBe(
      words.broadcastHeldBack.detail("March day", "WhatsApp", staffTime(DUE, PAUSEAI_UK_ORGANISATION), ""),
    );
    // A rolling one with no last day never stops by itself, so says no time it would.
    const rolling = await broadcast(
      { held_back_told: true, held_back_since: SINCE, after_days: 1, after_what: "first-seen" },
      { state: "sending" },
    );
    const going = (await broadcastWaiting.look(open({ mailingId: rolling })))!;
    expect(broadcastWaiting.words(going, {}, PAUSEAI_UK_ORGANISATION)?.extra).toEqual(
      broadcastsCopy.broadcastPages.rolling.heldBackNoEnd,
    );
  });

  it("finds no wait once a broadcast sends or stops, or for one gone, and the sweep ends it", async () => {
    await notifications();
    const going = await broadcast({}, { state: "sending" });
    const stopped = await broadcast({ waiting_since: SINCE, wait_reason: "pull" }, { state: "cancelled" });
    const waits = await broadcast({ waiting_since: SINCE, wait_reason: "pull" });
    for (const id of [going, stopped]) expect(await broadcastWaiting.look(open({ mailingId: id }))).toBeNull();
    expect(await broadcastWaiting.look(open({ mailingId: 0 }))).toBeNull();
    for (const id of [going, waits]) await notify(broadcastWaiting, { mailing: id }, {}, undefined);
    await sweepNotifications([broadcastWaiting], undefined);
    expect(await opened()).toEqual([{ kind: "broadcast-waiting", mailing: waits, template: null }]);
  });

  it("says why a broadcast gave up and how many it didn't reach, till it's resumed", async () => {
    await notifications();
    const id = await broadcast(
      { gave_up: true, wait_reason: "limit", waiting_since: SINCE },
      { channel: "text", state: "cancelled" },
    );
    const found = (await broadcastGaveUp.look(open({ mailingId: id })))!;
    expect(broadcastGaveUp.words(found, { people: 3 }, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.broadcastGaveUp.title("March day", "limit"),
      detail: words.broadcastGaveUp.detail("March day", "limit", "whatsapp"),
      action: words.broadcastGaveUp.action,
      href: `/staff/supporters/broadcasts/${id}`,
      extra: [words.broadcastGaveUp.notReached(3)],
    });
    expect(broadcastGaveUp.words(found, {}, PAUSEAI_UK_ORGANISATION)?.extra).toEqual([
      words.broadcastGaveUp.notReached(0),
    ]);
    await notify(broadcastGaveUp, { mailing: id }, { people: 3 }, undefined);
    await sweepNotifications([broadcastGaveUp], undefined);
    expect(await opened()).toHaveLength(1);
    // Resumed, it's no longer given up.
    await query("UPDATE mailings SET gave_up = false, state = 'sending' WHERE id = $1", [id]);
    expect(await broadcastGaveUp.look(open({ mailingId: id }))).toBeNull();
    expect(await broadcastGaveUp.look(open({ mailingId: 0 }))).toBeNull();
    await sweepNotifications([broadcastGaveUp], undefined);
    expect(await opened()).toEqual([]);
  });

  it("says a broadcast by Postmark that ran out of time stopped as Postmark held it back, not Gmail", async () => {
    const id = await broadcast(
      { provider: "postmark", gave_up: true, wait_reason: "limit", waiting_since: SINCE },
      { state: "cancelled" },
    );
    const found = (await broadcastGaveUp.look(open({ mailingId: id })))!;
    const { detail } = broadcastGaveUp.words(found, { people: 3 }, PAUSEAI_UK_ORGANISATION)!;
    expect(detail).toMatch(/Postmark/);
    expect(detail).not.toMatch(/Gmail/);
  });

  it("names a template sent for approval, who sent it and its words, till WhatsApp decides", async () => {
    await notifications();
    const template = await addTemplate("march", {
      status: "pending",
      condition: registeredFor("evt-1"),
      conditional: { status: "pending" },
    });
    const text = await textOn(template);
    const found = (await templateSubmitted.look(open({ templateId: template })))!;
    expect(templateSubmitted.words(found, {}, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.templateSubmitted.title("march, march, for some"),
      detail: words.templateSubmitted.detail("jo@pauseai.uk"),
      action: words.templateSubmitted.action,
      href: `/staff/supporters/broadcasts/${text}`,
      extra: [SAID, SAID],
    });
    // One made in WhatsApp Manager has no one who sent it.
    await query("UPDATE whatsapp_template_variants SET created_by = NULL");
    const unsent = (await templateSubmitted.look(open({ templateId: template })))!;
    expect(templateSubmitted.words(unsent, {}, PAUSEAI_UK_ORGANISATION)?.detail).toBe(
      words.templateSubmitted.detail(""),
    );
    await notify(templateSubmitted, { template }, {}, undefined);
    await sweepNotifications([templateSubmitted], undefined);
    expect(await opened()).toHaveLength(1);
    await query("UPDATE whatsapp_template_variants SET status = 'approved', approved_at = now(), stopped_at = NULL");
    expect(await templateSubmitted.look(open({ templateId: template }))).toBeNull();
    await sweepNotifications([templateSubmitted], undefined);
    expect(await opened()).toEqual([]);
  });

  it("finds nothing of a template deleted, or with no broadcast on it", async () => {
    const template = await addTemplate("march", { status: "pending" });
    expect(await templateSubmitted.look(open({ templateId: template }))).toBeNull();
    expect(await templateSubmitted.look(open({ templateId: 0 }))).toBeNull();
    expect(await templateApproved.look(open({ templateId: 0 }, { variant: 1 }))).toBeNull();
  });

  it("names a template approved, with each draft on it to schedule, till none is a draft", async () => {
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    await notifications();
    const template = await addTemplate("march");
    const { first } = await variantsOf(template);
    // One sent isn't a draft to schedule.
    await textOn(template, "sent");
    const draft = await textOn(template);
    const found = (await templateApproved.look(open({ templateId: template }, { variant: first })))!;
    expect(templateApproved.words(found, {}, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.templateApproved.title("march"),
      detail: words.templateApproved.detail,
      action: words.templateApproved.action,
      href: `/staff/supporters/broadcasts/${draft}`,
      extra: [SAID, `https://pauseai.uk/staff/supporters/broadcasts/${draft}`],
    });
    await notify(templateApproved, { template }, { variant: first }, undefined);
    await sweepNotifications([templateApproved], undefined);
    expect(await opened()).toHaveLength(1);
    // Scheduled, none on it is a draft.
    await query("UPDATE mailings SET state = 'scheduled' WHERE id = $1", [draft]);
    expect(await templateApproved.look(open({ templateId: template }, { variant: first }))).toBeNull();
    await sweepNotifications([templateApproved], undefined);
    expect(await opened()).toEqual([]);
  });

  it("names a template rejected and why, with the texts made drafts again or none, till it's sent again", async () => {
    vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
    await notifications();
    const template = await addTemplate("march", { status: "rejected", reason: "SCAM" });
    const { first } = await variantsOf(template);
    const text = await textOn(template);
    const found = (await templateRejected.look(open({ templateId: template }, { variant: first })))!;
    const link = `https://pauseai.uk/staff/supporters/broadcasts/${text}`;
    expect(templateRejected.words(found, { texts: 2 }, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.templateRejected.title("march"),
      detail: words.templateRejected.detail(rejectionWords("SCAM")),
      action: words.updateTemplate,
      href: `/staff/supporters/broadcasts/${text}`,
      extra: [words.templateRejected.unscheduled(2), SAID, link],
    });
    expect(templateRejected.words(found, {}, PAUSEAI_UK_ORGANISATION)?.extra).toEqual([SAID, link]);
    // A variant it isn't asked about, or one in another state, isn't it.
    expect(await templateRejected.look(open({ templateId: template }, {}))).toBeNull();
    expect(await templateApproved.look(open({ templateId: template }, { variant: first }))).toBeNull();
    await notify(templateRejected, { template }, { variant: first }, undefined);
    await sweepNotifications([templateRejected], undefined);
    expect(await opened()).toHaveLength(1);
    // Sent again, a new variant takes its place.
    const { id: again } = await addRow("whatsapp_template_variants", {
      name: "march",
      body: EVENT_WORDS,
      status: "pending",
    });
    await query("UPDATE whatsapp_templates SET default_variant_id = $2 WHERE id = $1", [template, again]);
    expect(await templateRejected.look(open({ templateId: template }, { variant: first }))).toBeNull();
    await sweepNotifications([templateRejected], undefined);
    expect(await opened()).toEqual([]);
  });

  it("names a template WhatsApp stopped, and how many texts stopped, till it allows it again", async () => {
    await notifications();
    const template = await addTemplate("march", { status: "paused" });
    const { first } = await variantsOf(template);
    const text = await textOn(template, "cancelled");
    const found = (await templateStopped.look(open({ templateId: template }, { variant: first })))!;
    expect(templateStopped.words(found, { texts: 1 }, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.templatePaused.title("march"),
      detail: words.templatePaused.detail("march", 1),
      action: words.updateTemplate,
      href: `/staff/supporters/broadcasts/${text}`,
    });
    expect(templateStopped.words(found, {}, PAUSEAI_UK_ORGANISATION)?.detail).toBe(
      words.templatePaused.detail("march", 0),
    );
    await notify(templateStopped, { template }, { variant: first }, undefined);
    await sweepNotifications([templateStopped], undefined);
    expect(await opened()).toHaveLength(1);
    await query("UPDATE whatsapp_template_variants SET status = 'approved', approved_at = now(), stopped_at = NULL");
    await sweepNotifications([templateStopped], undefined);
    expect(await opened()).toEqual([]);
  });

  it("names a template whose quality dropped, medium or low, till WhatsApp pauses it", async () => {
    await notifications();
    const template = await addTemplate("march", { status: "approved" });
    const { first } = await variantsOf(template);
    const text = await textOn(template, "draft");
    const found = (await templateQuality.look(open({ templateId: template }, { variant: first, quality: "RED" })))!;
    expect(templateQuality.words(found, { quality: "RED" }, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.templateQuality.title("march"),
      detail: words.templateQuality.detail(true),
      action: words.seeBroadcast,
      href: `/staff/supporters/broadcasts/${text}`,
    });
    expect(templateQuality.words(found, { quality: "YELLOW" }, PAUSEAI_UK_ORGANISATION)?.detail).toBe(
      words.templateQuality.detail(false),
    );
    await notify(templateQuality, { template }, { variant: first, quality: "YELLOW" }, undefined);
    await sweepNotifications([templateQuality], undefined);
    expect(await opened()).toHaveLength(1);
    await query("UPDATE whatsapp_template_variants SET status = 'paused', stopped_at = now()");
    await sweepNotifications([templateQuality], undefined);
    expect(await opened()).toEqual([]);
  });

  it("says what WhatsApp said of our number, linking to WhatsApp Manager, till it's dismissed", async () => {
    await notifications();
    vi.stubEnv("WHATSAPP_ACCOUNT_ID", "1234");
    const alert = { field: "account_update", value: { event: "DISABLED_UPDATE" } };
    const found = (await whatsAppAlert.look(open({}, { alert })))!;
    expect(whatsAppAlert.words(found, {}, PAUSEAI_UK_ORGANISATION)).toEqual({
      title: words.whatsAppAlert.title("account_update"),
      detail: words.whatsAppAlert.detail("account_update"),
      action: words.whatsAppAlert.action,
      href: "https://business.facebook.com/wa/manage/home/?waba_id=1234",
      extra: [JSON.stringify(alert.value, null, 2)],
    });
    await notify(whatsAppAlert, { nothing: true }, { alert }, undefined);
    await sweepNotifications([whatsAppAlert], undefined);
    expect(await opened()).toEqual([{ kind: "whatsapp-alert", mailing: null, template: null }]);
  });
});
