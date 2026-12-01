// The emails of notifications to staff (lib/email/notifications.server.ts),
// as Postmark gets them, for the tests of what sends them.
import { http, HttpResponse } from "msw";
import { vi } from "vitest";
import { server } from "./fixtures/msw";
import { query } from "@/lib/server/db.server";

/**
 * The account every database starts with, an admin, which a test's database
 * loses with the rest of its rows: notifications() adds it back. Nobody
 * deals with any category there, so every notification is the admins'.
 */
export const ADMIN = "admin@pauseai.uk";

/** An email's To line to `staff`, in the order notify() sends them: by address. */
export const toStaff = (...staff: string[]) => [...staff].sort().join(", ");

/** Gives the test's database its admin, with the supporters permission too, so they can open every page. */
export async function addAdmin(): Promise<void> {
  await query(
    `INSERT INTO staff_accounts (email, permissions, added_by) VALUES ($1, '{admin,supporters}', 'test')
     ON CONFLICT (email) DO NOTHING`,
    [ADMIN],
  );
}

export type Notification = { To: string; Cc?: string; Subject: string; TextBody: string };

/**
 * Gives the test's database its admin (addAdmin); sets Postmark's token and the site's
 * address; and records every email Postmark is asked to send, in order.
 * Unstub the environment after (vi.unstubAllEnvs).
 */
export async function notifications(): Promise<Notification[]> {
  await addAdmin();
  vi.stubEnv("POSTMARK_SERVER_TOKEN", "server-token");
  vi.stubEnv("SITE_ORIGIN", "https://pauseai.uk");
  const sent: Notification[] = [];
  server.use(
    http.post("https://api.postmarkapp.com/email", async ({ request }) => {
      sent.push((await request.json()) as Notification);
      return HttpResponse.json({ ErrorCode: 0, MessageID: `notification-${sent.length}` });
    }),
  );
  return sent;
}
