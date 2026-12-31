import "server-only";
import { query } from "@/lib/server/db.server";
import type { OpenNotification } from "./records.server";

// What the notifications about a mailing need, by its ID: those of replies
// to a mailing's letters and to a broadcast's copies. Each other kind looks
// up what it's about in its own module (OpenKind in notify.server.ts).

/** A mailing's or broadcast's title, and whether it went by email or text. */
export async function mailingOf({ mailingId }: OpenNotification) {
  const [mailing] = await query<{ id: number; title: string; channel: "email" | "text" }>(
    "SELECT id::int, title, channel FROM mailings WHERE id = $1",
    [mailingId],
  );
  return mailing;
}
