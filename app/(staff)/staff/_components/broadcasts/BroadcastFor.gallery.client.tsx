"use client";

// BroadcastFor's example (BroadcastFor.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import BroadcastFor from "./BroadcastFor";
import { exampleBroadcastSent } from "./BroadcastWriter.examples";
import { broadcastActions } from "./BroadcastWriter.gallery.client";
import { nothing } from "./BroadcastView.gallery.client";

/** A broadcast's page, as it stands: here, sent. */
export function BroadcastForExample() {
  return (
    <Logged>
      {(log) => (
        <BroadcastFor
          organisation={DEFAULT_ORGANISATION}
          data={exampleBroadcastSent}
          actions={{ ...broadcastActions(log), stop: nothing, reschedule: nothing, resume: nothing }}
        />
      )}
    </Logged>
  );
}
