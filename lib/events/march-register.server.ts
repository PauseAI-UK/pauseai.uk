import "server-only";
import { emailSettingsCopy } from "@/lib/content/pauseai-uk/email-settings";
import type { MarchRegistration } from "@/lib/march-registration";
import { serverProblems } from "@/lib/server/copy";
import { addLumaGuest, type LumaAddGuestResult } from "@/lib/server/outside-services/luma-guests.server";
import { query } from "@/lib/server/db.server";
import { note, problem } from "@/lib/server/problems.server";
import { sendBulkNotice } from "@/lib/supporters/email-settings.server";
import { addFormEntry } from "@/lib/supporters/form-entries.server";
import { MARCH_EVENT_ID, MARCH_FORM } from "./march.server";

// Signing someone up for the march, from its own form or another that asks
// whether they're coming to it, such as PauseCon's.

/**
 * Adds `registration` to the march's Luma event, which emails them its
 * confirmation, and keeps it as a march form entry, whatever Luma said,
 * emailing them a way to lift "No bulk emails" if it stops what they asked
 * for (sendBulkNotice). Says what Luma said; Luma not being set up is
 * reported here, and its failing where it failed (addLumaGuest).
 */
export async function registerForMarch(
  registration: MarchRegistration,
  request?: Request,
): Promise<LumaAddGuestResult["status"]> {
  const event = MARCH_EVENT_ID;
  const result = await addLumaGuest(event, {
    name: registration.name,
    email: registration.email,
    postcode: registration.postcode,
  });
  // Kept even when Luma didn't take them: they gave us their details. If it
  // can't be kept, Luma's answer still stands.
  await addFormEntry(MARCH_FORM, registration, [{ eventId: event, status: result.status }]).then(
    async (id) => {
      note(`[march] Kept sign-up ${id}: Luma ${result.status}.`);
      await sendBulkNotice(id, emailSettingsCopy.bulkNotice.where[MARCH_FORM], request);
    },
    (error: unknown) => problem(serverProblems.signUpNotKept(), error),
  );
  if (result.status === "not-configured") problem(serverProblems.lumaNotConfigured());
  return result.status;
}

/**
 * Whether `email` is signed up for the march already: a guest of its Luma
 * event, as the import last copied them, or one a form added since.
 */
export async function onMarch(email: string): Promise<boolean> {
  const rows = await query(
    `SELECT 1 FROM luma_guests g JOIN luma_people p USING (user_id)
     WHERE g.event_id = $1 AND g.removed_at IS NULL AND g.approval_status <> 'declined' AND p.email = lower(trim($2))
     UNION ALL
     SELECT 1 FROM form_entry_luma l JOIN form_entries f ON f.id = l.entry_id
     WHERE l.event_id = $1 AND l.status = 'added' AND f.email_lower = lower(trim($2))
     LIMIT 1`,
    [MARCH_EVENT_ID, email],
  );
  return rows.length > 0;
}
