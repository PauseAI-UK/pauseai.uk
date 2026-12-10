"use client";

// Decide, its sending logged (Decide.gallery.tsx).
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import { Decide, Decisions } from "./Decide";

/** Approve and Decline for Tom's bed, in Decisions: pressing one says so above them. */
export function DecideExample() {
  return (
    <Logged>
      {(log) => (
        <Decisions>
          <Decide
            name="Tom Brown"
            what="bed"
            fields={{ slug: "pausecon-2027", signup: 3 }}
            decide={async (form) => (log("decide")(form), { ok: true })}
          />
        </Decisions>
      )}
    </Logged>
  );
}
