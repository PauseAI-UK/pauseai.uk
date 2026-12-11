"use client";

// AccountPermissions' example that logs what its form does (AccountPermissions.gallery.tsx).
import { Logged, loggedDone } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import AccountPermissions from "./AccountPermissions";

/** Sam, who runs the waiting room and the events, with all of Outreach. Save logged. */
export function AccountPermissionsExample() {
  return (
    <Logged>
      {(log) => (
        <AccountPermissions
          email="sam.jones@pauseai.uk"
          permissions={["outreach", "politicians/asks", "supporters/waiting-room"]}
          save={loggedDone(log, "setPermissions")}
        />
      )}
    </Logged>
  );
}
