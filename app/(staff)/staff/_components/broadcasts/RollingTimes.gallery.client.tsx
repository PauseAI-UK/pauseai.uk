"use client";

// RollingTimes' examples, which keep or log what's chosen (RollingTimes.gallery.tsx).
import { useState } from "react";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import type { AfterWhat } from "@/lib/broadcasts/rolling";
import { ChangeRollingForm, HowItGoes, RollingRows } from "./RollingTimes";

/** Once or Rolling, Rolling chosen to start with, each choice kept. */
export function HowItGoesExample() {
  const [rolling, setRolling] = useState(true);
  return <HowItGoes rolling={rolling} onChange={setRolling} />;
}

/**
 * The fields of an event message counting from sign-ups for the Parliament
 * Lobby, a day after, with no last day or, `ended`, one in the new year,
 * far enough ahead that the page, rendered when the site is built, shows
 * the same day as the browser does; each change kept. `gone`, its filters
 * no longer have the event, so offer only first seen.
 */
export function RollingRowsExample({ ended = false, gone = false }: { ended?: boolean; gone?: boolean }) {
  const [fields, setFields] = useState<{ afterDays: number; afterWhat: AfterWhat; lastDay: string | null }>({
    afterDays: 1,
    afterWhat: "event-signup",
    lastDay: ended ? "2027-02-24" : null,
  });
  return (
    <RollingRows
      {...fields}
      offered={gone ? ["first-seen"] : ["event-signup", "first-seen"]}
      events={gone ? [] : ["Parliament Lobby"]}
      onChange={(changes) => setFields({ ...fields, ...changes })}
    />
  );
}

/** Change the times' form for one adding people a day after they sign up, until 24 February. */
export function ChangeRollingFormExample() {
  return (
    <Logged>
      {(log) => (
        <ChangeRollingForm
          id={5}
          afterDays={1}
          afterWhat="event-signup"
          lastDay="2027-02-24"
          events={["Parliament Lobby"]}
          action={(form) => {
            log("rescheduleBroadcastNow")(form);
            return Promise.resolve({ ok: true });
          }}
        />
      )}
    </Logged>
  );
}
