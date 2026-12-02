"use client";

// NotificationsCard's examples that log what their forms do (NotificationsCard.gallery.tsx).
import { Logged, loggedDone } from "@/app/(tools)/gallery/_components/wiring";
import Grid from "../ui/Grid";
import NotificationsCard from "./NotificationsCard";

const OTHERS = {
  broadcasts: ["jo@pauseai.uk"],
  "waiting-room": [],
  campaigns: ["samuel.whitlock@pauseai.uk"],
  mailings: ["samuel.whitlock@pauseai.uk"],
  events: ["admin@pauseai.uk"],
  press: ["admin@pauseai.uk"],
  technical: ["admin@pauseai.uk"],
};

/**
 * Your own, with the supporters permission, so not technical things: you're
 * on All for broadcasts, which Jo is too, and the waiting room, which only
 * you are; Samuel is on All for campaigns and mailings, and the admin for
 * events and press. Neither broadcasts nor the waiting room is emailed. Save logged.
 */
export function YourNotificationsExample() {
  return (
    <Logged>
      {(log) => (
        <Grid>
          <NotificationsCard
            allowed={["campaigns", "broadcasts", "waiting-room", "mailings", "events", "press"]}
            dealsWith={["broadcasts", "waiting-room"]}
            others={OTHERS}
            notEmailed={["waiting-room", "broadcasts"]}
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
            allowed={["campaigns", "broadcasts", "waiting-room", "mailings", "events", "press"]}
            dealsWith={["broadcasts", "waiting-room"]}
            others={OTHERS}
            notEmailed={["waiting-room", "broadcasts"]}
            of="alex@pauseai.uk"
            save={loggedDone(log, "setDealsWith")}
          />
        </Grid>
      )}
    </Logged>
  );
}
