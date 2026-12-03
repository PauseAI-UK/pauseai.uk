"use client";

// A conference's people waiting for staff, Approve and Decline logged (WaitingList.gallery.tsx).
import { Logged } from "@/app/(tools)/gallery/_components/wiring";
import type { WaitingPerson } from "@/lib/conferences/waiting";
import WaitingList from "./WaitingList";

/** The list of `people` waiting at a conference, its buttons logged. */
export function WaitingListExample({ people }: { people: WaitingPerson[] }) {
  return (
    <Logged>
      {(log) => (
        <WaitingList
          slug="pausecon-2027"
          people={people}
          decide={(form) => (log("decide")(form), Promise.resolve({ ok: true }))}
        />
      )}
    </Logged>
  );
}
