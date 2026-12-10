"use client";

// MyGmail's example that logs Disconnect (MyGmail.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { Logged, loggedDone } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import { exampleGmailAccount } from "../letters/LetterThread.examples";
import MyGmail from "./MyGmail";

/** Your Gmail on your own page, connected or not, Disconnect logged. */
export function MyGmailExample({ connected, outcome = "" }: { connected: boolean; outcome?: string }) {
  return (
    <Logged>
      {(log) => (
        <MyGmail
          organisation={DEFAULT_ORGANISATION}
          me="jo@pauseai.uk"
          account={connected ? exampleGmailAccount : undefined}
          outcome={outcome}
          disconnect={loggedDone(log, "disconnect")}
        />
      )}
    </Logged>
  );
}
