"use client";

// BroadcastConsent's example, which logs what's picked (BroadcastConsent.gallery.tsx).
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import BroadcastConsent from "./BroadcastConsent";

/**
 * The Consent: neither channel chosen yet, as on New broadcast; texts chosen, their topics to pick; one with words of
 * its own, so only by its channel; an event message, to those going to events; and at an organisation that can't
 * send texts, email alone.
 */
export function BroadcastConsentExample() {
  return (
    <Logged>
      {(log) => (
        <>
          <BroadcastConsent
            value=""
            channel="email"
            written={false}
            pending={false}
            pick={log("pick")}
            shown=""
            show={log("show")}
            texts
          />
          <BroadcastConsent
            value=""
            channel="email"
            written={false}
            pending={false}
            pick={log("pick")}
            shown="phone"
            show={log("show")}
            texts
          />
          <BroadcastConsent
            value="email:newsletter:yes"
            channel="email"
            written
            pending={false}
            pick={log("pick")}
            shown="email"
            show={log("show")}
            texts
          />
          <BroadcastConsent
            value="email:going"
            channel="email"
            written={false}
            pending={false}
            pick={log("pick")}
            shown="email"
            show={log("show")}
            texts
          />
          <BroadcastConsent
            value=""
            channel="email"
            written={false}
            pending={false}
            pick={log("pick")}
            shown="email"
            show={log("show")}
            texts={false}
          />
        </>
      )}
    </Logged>
  );
}
