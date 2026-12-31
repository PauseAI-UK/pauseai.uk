"use client";

// Watching's examples, whose forms are logged (Watching.gallery.tsx).
import { staffHref } from "@/lib/staff-links";
import { Logged, type Log } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import StaffLink from "../ui/StaffLink";
import { cornerActionClass } from "../ui/CornerActions";
import Watching, { WatchForm } from "./Watching";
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

/** Edit, after who's watching, as a campaign's page has it. */
const edit = (
  <StaffLink className={cornerActionClass} href={staffHref.editCampaign("back-the-bill")}>
    Edit
  </StaffLink>
);

/**
 * The top right as Sam sees it, watching, with Edit; as Lee does, who
 * isn't; on a draft nobody watches; and with no watching, Edit alone.
 */
export function WatchingExample() {
  return (
    <Logged>
      {(log) => (
        <div style={{ display: "grid", gap: "var(--space-4)", justifyItems: "start" }}>
          <Watching
            watch={{ watchers: exampleWatchers, you: "sam@pauseai.uk", name: "id", value: 212, action: logged(log) }}
          >
            {edit}
          </Watching>
          <Watching
            watch={{ watchers: exampleWatchers, you: "lee@pauseai.uk", name: "id", value: 213, action: logged(log) }}
          />
          <Watching
            watch={{ watchers: [], you: "lee@pauseai.uk", name: "slug", value: "back-the-bill", action: logged(log) }}
          />
          <Watching>{edit}</Watching>
        </div>
      )}
    </Logged>
  );
}

/** Watch and Stop watching, as the foot of a bubble of who's watching has them, each logging what it sends. */
export function WatchFormExample() {
  return (
    <Logged>
      {(log) => (
        <div style={{ display: "grid", gap: "var(--space-4)", maxWidth: "20rem" }}>
          <WatchForm name="id" value={212} watching action={logged(log)} />
          <WatchForm name="slug" value="back-the-bill" watching={false} action={logged(log)} />
        </div>
      )}
    </Logged>
  );
}
