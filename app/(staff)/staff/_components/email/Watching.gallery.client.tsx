"use client";

// Watching's examples, whose forms are logged (Watching.gallery.tsx).
import { Logged, type Log } from "@/app/(tools)/gallery/_components/wiring";
import StaffLink from "../ui/StaffLink";
import { menuItemClass } from "../ui/Menu";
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

/** Edit, an item of the menu, as a campaign's page has it. */
const edit = (
  <StaffLink className={menuItemClass} href="/staff/campaigns/back-the-bill/edit">
    Edit
  </StaffLink>
);

/**
 * The top right as Sam sees it, watching; as Lee does, who isn't; on a
 * draft nobody watches; and with no watching, the menu alone.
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
