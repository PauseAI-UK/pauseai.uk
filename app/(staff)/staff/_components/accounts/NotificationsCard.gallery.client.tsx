"use client";

// NotificationsCard's examples that log what their forms do (NotificationsCard.gallery.tsx).
import { Logged, loggedDone } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import Grid from "../ui/Grid";
import NotificationsCard from "./NotificationsCard";
import { NOTIFICATION_PARTS } from "@/lib/email/notification-kinds";

const OTHERS = {
  "supporters/campaigns": ["samuel.whitlock@pauseai.uk"],
  "supporters/broadcasts": ["jo@pauseai.uk"],
  "supporters/waiting-room": [],
  "politicians/mailings": ["samuel.whitlock@pauseai.uk"],
  "politicians/correspondence": ["admin@pauseai.uk"],
  "politicians/addresses-to-fix": ["samuel.whitlock@pauseai.uk"],
  "outreach/events": ["admin@pauseai.uk"],
  "outreach/conferences": ["admin@pauseai.uk"],
  "outreach/press": ["admin@pauseai.uk"],
  "admin/scheduled-jobs": ["admin@pauseai.uk"],
  "admin/errors": ["admin@pauseai.uk"],
};

/** The parts with notifications someone who opens Supporters, Politicians and Outreach whole can open: all but Admin's. */
const OPENED = NOTIFICATION_PARTS.filter((part) => !part.startsWith("admin/"));

/**
 * Your own, opening Supporters, Politicians and Outreach whole, so not
 * Admin's parts: you're on All for the whole of Outreach, for broadcasts,
 * which Jo is too, and the waiting room, which only you are; Samuel is on
 * All for campaigns, mailings and addresses to fix, and the admin for the
 * rest. Neither broadcasts nor the waiting room is emailed. Save logged.
 */
export function YourNotificationsExample() {
  return (
    <Logged>
      {(log) => (
        <Grid>
          <NotificationsCard
            allowed={OPENED}
            sections={["supporters", "politicians", "outreach"]}
            dealsWith={["supporters/broadcasts", "supporters/waiting-room", "outreach"]}
            others={OTHERS}
            notEmailed={["supporters/waiting-room", "supporters/broadcasts"]}
            save={loggedDone(log, "setMyNotifications")}
          />
        </Grid>
      )}
    </Logged>
  );
}

/** The same person's, as an admin sees it: every part with notifications, All and Email off for Admin's. Save logged. */
export function TheirNotificationsExample() {
  return (
    <Logged>
      {(log) => (
        <Grid>
          <NotificationsCard
            allowed={OPENED}
            sections={["supporters", "politicians", "outreach"]}
            dealsWith={["supporters/broadcasts", "supporters/waiting-room", "outreach"]}
            others={OTHERS}
            notEmailed={["supporters/waiting-room", "supporters/broadcasts"]}
            of="alex@pauseai.uk"
            save={loggedDone(log, "setNotificationsNow")}
          />
        </Grid>
      )}
    </Logged>
  );
}
