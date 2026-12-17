"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FieldError } from "@/components/ui/Field";
import { postJson } from "@/lib/ask-server";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { secondSendWhen, type SecondSendState } from "@/lib/campaigns/second-send";
import type { AfterSending as Shown } from "@/lib/campaigns/thank-you.server";
import styles from "./AfterSending.module.css";

const PATH = "/api/email-your-mp/thank-you";
const sent = copy.sent;

/**
 * Under the thanks for a letter just sent, by its key: its second send,
 * which they can cancel and ask for again until it goes. Asked of the
 * server once the page loads.
 */
export default function AfterSending({ writerKey }: { writerKey: string }) {
  // undefined until the server answers, null if it has nothing to show.
  const [shown, setShown] = useState<Shown | null>();

  useEffect(() => {
    postJson<Shown | null>(PATH, { key: writerKey, ask: "read" }).then(setShown, () => setShown(null));
  }, [writerKey]);

  return shown ? <AfterSendingView writerKey={writerKey} shown={shown} /> : null;
}

/** What AfterSending shows, once the server has answered for the letter `writerKey`. */
export function AfterSendingView({ writerKey, shown }: { writerKey: string; shown: Shown }) {
  return shown.secondSend && <SecondSend writerKey={writerKey} {...shown.secondSend} />;
}

/** The second send: when it goes, and the button to cancel it or ask for it again, while it can change. */
function SecondSend({ writerKey, state, at }: { writerKey: string; state: SecondSendState; at: string }) {
  const [now, setNow] = useState(state);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const { day, time } = secondSendWhen(at);
  // Declined on Check your letter: nothing to say.
  if (now === "declined") return null;

  async function choose(wanted: boolean) {
    setPending(true);
    setFailed(false);
    try {
      const { state } = await postJson<{ state: SecondSendState | null }>(PATH, {
        key: writerKey,
        ask: "second-send",
        wanted,
      });
      if (state) setNow(state);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const cancelled = now === "cancelled";
  return (
    <div className={styles.secondSend}>
      <p className={styles.line} role="status">
        {cancelled ? sent.secondSend.cancelled : sent.secondSend.scheduled(day, time)}
      </p>
      {(now === "wanted" || cancelled) && (
        <Button variant="ghost" size="small" type="button" pending={pending} onClick={() => void choose(cancelled)}>
          {cancelled ? sent.secondSend.again(day, time) : sent.secondSend.cancel}
        </Button>
      )}
      {failed && <FieldError announce="alert">{sent.secondSend.failed}</FieldError>}
    </div>
  );
}
