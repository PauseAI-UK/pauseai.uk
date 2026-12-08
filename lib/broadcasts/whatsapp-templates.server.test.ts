import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { http, HttpResponse } from "msw";
import { query } from "@/lib/server/db.server";
import { addFollower, addTemplate, startSending } from "@/tests/broadcast-fixtures";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { server } from "@/tests/fixtures/msw";
import { ADMIN, notifications, toStaff } from "@/tests/notifications";
import { createBroadcastDraft } from "./new-draft.server";
import { applyTemplateQuality, applyTemplateStatus, checkTemplates } from "./whatsapp-templates.server";
import { broadcastProblems, broadcastsCopy } from "./copy";

const words = broadcastsCopy.notifications.templateRejectedWhy;
const TEMPLATES = /graph\.facebook\.com\/.*\/message_templates/;

beforeEach(() => {
  vi.stubEnv("WHATSAPP_TOKEN", "token");
  vi.stubEnv("WHATSAPP_ACCOUNT_ID", "fixture-account");
});
afterEach(() => vi.unstubAllEnvs());

/** The variant of template $1, which has one, in a query of `whatsapp_template_variants`. */
const ITS_VARIANT = "id = (SELECT default_variant_id FROM whatsapp_templates WHERE id = $1)";

/** A template of one variant, named `name` here and `meta` at WhatsApp, in `status`; the template's ID. */
async function template(name: string, status = "pending", meta: string | null = `${name}_1`): Promise<number> {
  const id = await addTemplate(name, { status });
  await query(`UPDATE whatsapp_template_variants SET meta_name = $2 WHERE ${ITS_VARIANT}`, [id, meta]);
  return id;
}

/** A draft text on template `id`, as one sent for approval is: the text's ID. */
async function draftOn(id: number): Promise<number> {
  const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
  await query("UPDATE mailings SET title = 'March day', template_id = $2 WHERE id = $1", [text, id]);
  return text;
}

/** A template's variant as kept: its status, category, and whether it's stopped. */
const stateOf = async (id: number) =>
  (
    await query<{ status: string; category: string | null; stopped: boolean }>(
      `SELECT status, category, stopped_at IS NOT NULL AS stopped FROM whatsapp_template_variants WHERE ${ITS_VARIANT}`,
      [id],
    )
  )[0];

describeWithDatabase("what WhatsApp decides of our templates", () => {
  useTestDatabase();

  it("approves one waiting, with the category WhatsApp gave it, emailing staff", async () => {
    const sent = await notifications();
    const id = await template("march");
    await draftOn(id);
    expect(await applyTemplateStatus("march_1", "APPROVED", null, "MARKETING")).toBe(true);
    expect(await stateOf(id)).toEqual({ status: "approved", category: "MARKETING", stopped: false });
    expect(sent.map((email) => email.Subject)).toEqual([broadcastsCopy.notifications.templateApproved.title("march")]);
    // Told again, nothing changes.
    expect(await applyTemplateStatus("march_1", "APPROVED", null)).toBe(false);
  });

  it("keeps a category it gives only if it's one we know", async () => {
    await notifications();
    const id = await template("march");
    expect(await applyTemplateStatus("march_1", "", null, "SOMETHING")).toBe(false);
    expect((await stateOf(id)).category).toBeNull();
    expect(await applyTemplateStatus("march_1", "", null, "UTILITY")).toBe(false);
    expect((await stateOf(id)).category).toBe("UTILITY");
  });

  it("finds one made in WhatsApp Manager by its own name", async () => {
    await notifications();
    const id = await template("write_to_your_mp", "pending", null);
    expect(await applyTemplateStatus("write_to_your_mp", "APPROVED", null)).toBe(true);
    expect((await stateOf(id)).status).toBe("approved");
  });

  it("changes nothing for a template it doesn't know, or a status it says nothing by", async () => {
    await notifications();
    expect(await applyTemplateStatus("nobody_1", "APPROVED", null)).toBe(false);
    const id = await template("march");
    expect(await applyTemplateStatus("march_1", "FLAGGED", null)).toBe(false);
    expect((await stateOf(id)).status).toBe("pending");
  });

  it("rejects one waiting, keeping WhatsApp's code for why and emailing it in plain words, but not one it has decided already", async () => {
    const sent = await notifications();
    const id = await template("march");
    await draftOn(id);
    expect(await applyTemplateStatus("march_1", "REJECTED", "PROMOTIONAL")).toBe(true);
    expect(
      await query(`SELECT status, rejected_reason AS reason FROM whatsapp_template_variants WHERE ${ITS_VARIANT}`, [
        id,
      ]),
    ).toEqual([{ status: "rejected", reason: "PROMOTIONAL" }]);
    expect(sent.map((email) => email.Subject)).toEqual([broadcastsCopy.notifications.templateRejected.title("march")]);
    expect(sent[0]!.TextBody).toContain(words.reasons.PROMOTIONAL);
    const approved = await template("social", "approved");
    expect(await applyTemplateStatus("social_1", "REJECTED", null)).toBe(false);
    expect((await stateOf(approved)).status).toBe("approved");
  });

  it("pauses or disables one approved, stopping the texts on it and telling staff, and approves it again", async () => {
    const sent = await notifications();
    await addFollower("usr-jane", "jane@example.com", "Jane Smith", { phone: "+447700900123" });
    const id = await template("march", "approved");
    const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
    await query(
      "UPDATE mailings SET title = 'March day', template_id = $2, due_at = now(), state = 'scheduled' WHERE id = $1",
      [text, id],
    );
    await startSending(text);
    expect(await applyTemplateStatus("march_1", "PAUSED", null)).toBe(true);
    expect(await stateOf(id)).toMatchObject({ status: "paused", stopped: true });
    expect(await query("SELECT state, wait_reason AS reason FROM mailings WHERE id = $1", [text])).toEqual([
      { state: "cancelled", reason: "template" },
    ]);
    expect(sent.map((email) => email.Subject)).toEqual([
      broadcastsCopy.notifications.broadcastGaveUp.title("March day", "template"),
      broadcastsCopy.notifications.templatePaused.title("march"),
    ]);
    // Paused, it can't be paused again; approved again, it can be sent on.
    expect(await applyTemplateStatus("march_1", "PAUSED", null)).toBe(false);
    expect(await applyTemplateStatus("march_1", "APPROVED", null)).toBe(true);
    expect(await stateOf(id)).toMatchObject({ status: "approved", stopped: false });
    expect(await applyTemplateStatus("march_1", "DISABLED", null)).toBe(true);
    expect((await stateOf(id)).status).toBe("disabled");
    expect(await applyTemplateStatus("march_1", "REINSTATED", null)).toBe(true);
    expect((await stateOf(id)).status).toBe("approved");
  });

  it("tells the texts' watchers when a template's quality drops, afresh each time, till it's high again or paused", async () => {
    const sent = await notifications();
    const id = await template("march", "approved");
    const text = await draftOn(id);
    await addRow("staff_accounts", {
      email: "sam@pauseai.uk",
      permissions: ["supporters", "politicians", "outreach", "admin/scheduled-jobs"],
    });
    await addRow("watchers", { mailing_id: text, email: "sam@pauseai.uk", why: "scheduled" });
    const open = () =>
      query<{ quality: string }>(
        "SELECT facts->>'quality' AS quality FROM notifications WHERE kind = 'template-quality' AND ended_at IS NULL",
      );
    const quality = broadcastsCopy.notifications.templateQuality;
    // Pending, or a template it doesn't know, changes nothing.
    expect(await applyTemplateQuality("march_1", "UNKNOWN")).toBe(false);
    expect(await applyTemplateQuality("other_1", "RED")).toBe(false);
    expect(await applyTemplateQuality("march_1", "YELLOW")).toBe(true);
    expect(sent.map((email) => [email.Subject, email.To])).toEqual([
      [quality.title("march"), toStaff(ADMIN, "sam@pauseai.uk")],
    ]);
    expect(sent[0]!.TextBody).toContain(quality.detail(false));
    expect(sent[0]!.TextBody).toContain(
      `${broadcastsCopy.notifications.seeBroadcast}: https://pauseai.uk/staff/supporters/broadcasts/${text}`,
    );
    // Lower again: emailed again, the one before ended.
    expect(await applyTemplateQuality("march_1", "RED")).toBe(true);
    expect(sent[1]!.TextBody).toContain(quality.detail(true));
    expect(await open()).toEqual([{ quality: "RED" }]);
    // High again: it ends.
    expect(await applyTemplateQuality("march_1", "GREEN")).toBe(true);
    expect(await open()).toEqual([]);
    // Paused while low: the stop takes over.
    await applyTemplateQuality("march_1", "RED");
    expect(await applyTemplateStatus("march_1", "PAUSED", null)).toBe(true);
    expect(await open()).toEqual([]);
  });

  it("asks WhatsApp only while a template waits or a text is to go, and applies what it says", async () => {
    await notifications();
    let asked = 0;
    server.use(
      http.get(TEMPLATES, () => {
        asked++;
        return HttpResponse.json({
          data: [
            { id: "1", name: "march_1", status: "APPROVED", category: "MARKETING" },
            { id: "2", name: "rain_1", status: "REJECTED", category: "MARKETING", rejected_reason: "SCAM" },
          ],
        });
      }),
    );
    await checkTemplates();
    expect(asked).toBe(0);
    const march = await template("march");
    const rain = await template("rain");
    // Where WhatsApp doesn't send, there's nothing to ask.
    vi.stubEnv("WHATSAPP_TOKEN", "");
    await checkTemplates();
    expect(asked).toBe(0);
    vi.stubEnv("WHATSAPP_TOKEN", "token");
    await checkTemplates();
    expect(asked).toBe(1);
    expect(await stateOf(march)).toMatchObject({ status: "approved", category: "MARKETING" });
    expect((await stateOf(rain)).status).toBe("rejected");
    // None waits now, but a text is to go.
    const text = (await createBroadcastDraft("jo@pauseai.uk", { contact: "text:events:yes" }))!;
    await query(
      "UPDATE mailings SET title = 'March day', template_id = $2, due_at = now(), state = 'sending' WHERE id = $1",
      [text, march],
    );
    await checkTemplates();
    expect(asked).toBe(2);
  });

  it("reports it, and changes nothing, while WhatsApp doesn't answer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    server.use(http.get(TEMPLATES, () => HttpResponse.json({ error: { message: "Down" } }, { status: 500 })));
    const id = await template("march");
    await checkTemplates();
    expect((await stateOf(id)).status).toBe("pending");
    expect(console.error).toHaveBeenCalledWith(broadcastProblems.whatsAppUnanswered().what, expect.anything());
  });
});
