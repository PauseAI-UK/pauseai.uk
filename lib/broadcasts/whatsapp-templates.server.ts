import "server-only";
import { onChannel } from "@/lib/providers";
import { reviewTemplate } from "./drafts.server";
import { textBackend } from "./providers.server";
import { stopTextsOn } from "./sending.server";
import { query } from "@/lib/server/db.server";
import { notifyAfresh } from "@/lib/email/notify.server";
import { ended } from "@/lib/notifications/records.server";
import { sweepBroadcastNotifications, templateQuality, templateStopped } from "./broadcast-notifications.server";
import { listTemplates } from "@/lib/server/outside-services/whatsapp.server";
import { broadcastProblems } from "./copy";
import { orFallback } from "@/lib/server/outside-services/fallback.server";

// What WhatsApp decides of our templates, told by its webhook
// (whatsapp-webhooks.server.ts), or found by asking it each run of the sending
// while one waits for it or a text is to go (checkTemplates), in case a
// webhook went astray: approved or rejected; or, once approved, its quality
// lowered, a warning; paused or disabled for its quality, which stops the
// texts on it; or approved again.
// A template is found by the name WhatsApp has it by: one sent from here
// has its own (meta_name); one made in WhatsApp Manager is called that here.
// One staff deleted is passed over, as its name may be WhatsApp's for another.

/**
 * Applies a status WhatsApp gives template `name`, and the category it
 * approved it as, if it says. Says whether it changed anything.
 */
export async function applyTemplateStatus(
  name: string,
  status: string,
  reason: string | null,
  category?: string,
): Promise<boolean> {
  const [template] = await query<{ id: number; status: string; name: string }>(
    "SELECT id::int AS id, status, name FROM whatsapp_template_variants WHERE coalesce(meta_name, name) = $1 AND status <> 'deleted'",
    [name],
  );
  if (!template) return false;
  if (category && ["MARKETING", "UTILITY", "AUTHENTICATION"].includes(category)) {
    await query("UPDATE whatsapp_template_variants SET category = $2 WHERE id = $1", [template.id, category]);
  }
  if (status === "APPROVED" || status === "REINSTATED") {
    if (template.status === "pending") return reviewTemplate(template.id, { approved: true });
    if (template.status !== "paused" && template.status !== "disabled") return false;
    await query("UPDATE whatsapp_template_variants SET status = 'approved', stopped_at = NULL WHERE id = $1", [
      template.id,
    ]);
    await sweepBroadcastNotifications();
    return true;
  }
  if (status === "REJECTED") {
    return template.status === "pending" && reviewTemplate(template.id, { approved: false, reason: reason ?? "NONE" });
  }
  if ((status === "PAUSED" || status === "DISABLED") && template.status === "approved") {
    await query("UPDATE whatsapp_template_variants SET status = $2, stopped_at = now() WHERE id = $1", [
      template.id,
      status.toLowerCase(),
    ]);
    const stopped = await stopTextsOn(template.id);
    const templates = await query<{ id: number }>(
      "SELECT id::int AS id FROM whatsapp_templates WHERE $1 IN (default_variant_id, conditional_variant_id) ORDER BY id",
      [template.id],
    );
    for (const { id } of templates) {
      await notifyAfresh(templateStopped, { template: id }, { variant: template.id, texts: stopped });
    }
    // Its quality's warning, if it had one, gives way to the stop.
    await sweepBroadcastNotifications();
    return true;
  }
  return false;
}

/**
 * Applies WhatsApp's new quality score for template `name`: a drop to
 * medium (YELLOW) or low (RED) tells the watchers of the texts on each
 * template with it, afresh each time; back to high (GREEN) ends that.
 * WhatsApp's UNKNOWN, a score still pending, changes nothing. Says whether
 * it changed anything.
 */
export async function applyTemplateQuality(name: string, score: string): Promise<boolean> {
  if (!["GREEN", "YELLOW", "RED"].includes(score)) return false;
  const [variant] = await query<{ id: number }>(
    "SELECT id::int AS id FROM whatsapp_template_variants WHERE coalesce(meta_name, name) = $1 AND status <> 'deleted'",
    [name],
  );
  if (!variant) return false;
  const templates = await query<{ id: number }>(
    "SELECT id::int AS id FROM whatsapp_templates WHERE $1 IN (default_variant_id, conditional_variant_id) ORDER BY id",
    [variant.id],
  );
  for (const { id } of templates) {
    if (score === "GREEN") await ended("template-quality", { template: id });
    else await notifyAfresh(templateQuality, { template: id }, { variant: variant.id, quality: score });
  }
  return true;
}

/**
 * Asks WhatsApp what it has decided of our templates, and applies it, while
 * one waits for it or a text is to go; reports it if WhatsApp doesn't answer.
 */
export async function checkTemplates(): Promise<void> {
  const [{ needed }] = await query<{ needed: boolean }>(
    `SELECT EXISTS (SELECT 1 FROM whatsapp_template_variants WHERE status = 'pending')
       OR EXISTS (SELECT 1 FROM mailings m WHERE ${onChannel("m", "text")} AND m.state IN ('scheduled', 'sending')) AS needed`,
  );
  if (!needed) return;
  const backend = await textBackend();
  if (!backend) return;
  const templates = await orFallback(broadcastProblems.whatsAppUnanswered(), undefined, () =>
    listTemplates(backend.keys),
  );
  if (!templates) return;
  for (const template of templates) {
    await applyTemplateStatus(template.name, template.status, template.rejectedReason, template.category);
  }
}
