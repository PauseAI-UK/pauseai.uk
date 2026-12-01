"use client";

// Watching's examples, whose forms are logged (Watching.gallery.tsx).
import { Logged, type Log } from "@/app/(tools)/gallery/_components/wiring";
import Watching from "./Watching";
import type { WatcherRow } from "./WatcherList";

/** Jo made it, and Sam, who's looking, scheduled it. */
export const exampleWatchers: WatcherRow[] = [
  { email: "jo@pauseai.uk", why: "created" },
  { email: "sam@pauseai.uk", why: "scheduled" },
];

/** A stand-in for the Server Action: logs what its form sends, and answers that it's done. */
const logged = (log: Log) => (form: FormData) => {
  log("watch")(form);
  return Promise.resolve({ ok: true as const });
};

/** The button as Sam sees it, watching, and as Lee does, who isn't; and on a draft nobody watches. */
export function WatchingExample() {
  return (
    <Logged>
      {(log) => (
        <div style={{ display: "flex", gap: "var(--space-4)", flexWrap: "wrap" }}>
          <Watching watchers={exampleWatchers} you="sam@pauseai.uk" name="id" value={212} action={logged(log)} />
          <Watching watchers={exampleWatchers} you="lee@pauseai.uk" name="id" value={213} action={logged(log)} />
          <Watching watchers={[]} you="lee@pauseai.uk" name="slug" value="back-the-bill" action={logged(log)} />
        </div>
      )}
    </Logged>
  );
}
