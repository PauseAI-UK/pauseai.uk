"use client";

// NotificationStrips' example, whose Dismiss is logged (NotificationStrips.gallery.tsx).
import { Logged, type Log } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import type { NotificationStrip } from "@/lib/notifications/records.server";
import NotificationStrips from "./NotificationStrips";
import { exampleStrips } from "./NotificationStrips.examples";

/** A stand-in for the Server Action: logs what its form sends, and answers that it's done. */
const logged = (log: Log) => (form: FormData) => {
  log("dismiss")(form);
  return Promise.resolve({ ok: true as const });
};

/** `strips`, by default a to do of yours, something broken of someone else's, and news, with Dismiss. */
export function NotificationStripsExample({ strips = exampleStrips }: { strips?: NotificationStrip[] }) {
  return <Logged>{(log) => <NotificationStrips strips={strips} dismiss={logged(log)} />}</Logged>;
}
