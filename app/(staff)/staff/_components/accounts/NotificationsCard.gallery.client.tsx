"use client";

// NotificationsCard's examples that log what their forms do (NotificationsCard.gallery.tsx).
import { Logged, loggedDone } from "@/app/(tools)/gallery/_components/wiring";
import Grid from "../ui/Grid";
import NotificationsCard from "./NotificationsCard";

const OTHERS = {
  broadcasts: ["jo@pauseai.uk"],
  supporters: [],
  letters: ["samuel.whitlock@pauseai.uk"],
  events: ["admin@pauseai.uk"],
  press: ["admin@pauseai.uk"],
  technical: ["admin@pauseai.uk"],
};

/**
 * Your own, with the supporters permission, so not technical things: you're
 * on All for broadcasts, which Jo is too, and supporters, which only you
 * are; Samuel is on All for letters, and the admin for events and press.
 * Neither broadcasts nor supporters are emailed. Save logged.
 */
export function YourNotificationsExample() {
  return (
    <Logged>
      {(log) => (
        <Grid>
          <NotificationsCard
            allowed={["broadcasts", "supporters", "letters", "press", "events"]}
            dealsWith={["broadcasts", "supporters"]}
            others={OTHERS}
            notEmailed={["supporters", "broadcasts"]}
            save={loggedDone(log, "setMyNotifications")}
          />
        </Grid>
      )}
    </Logged>
  );
}

/** The same person's, as an admin sees it: every category, All off for technical, whether it's emailed said. Save logged. */
export function TheirNotificationsExample() {
  return (
    <Logged>
      {(log) => (
        <Grid>
          <NotificationsCard
            allowed={["broadcasts", "supporters", "letters", "press", "events"]}
            dealsWith={["broadcasts", "supporters"]}
            others={OTHERS}
            notEmailed={["supporters", "broadcasts"]}
            of="alex@pauseai.uk"
            save={loggedDone(log, "setDealsWith")}
          />
        </Grid>
      )}
    </Logged>
  );
}
