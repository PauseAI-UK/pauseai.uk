"use client";

// AccountPermissions' example that logs what its form does (AccountPermissions.gallery.tsx).
import { Logged, loggedDone } from "@/app/(tools)/gallery/_components/wiring";
import AccountPermissions from "./AccountPermissions";

/** Alex, with the supporters permission but not admin. Save logged. */
export function AccountPermissionsExample() {
  return (
    <Logged>
      {(log) => (
        <AccountPermissions
          email="alex@pauseai.uk"
          permissions={["supporters"]}
          save={loggedDone(log, "saveStaffAccount")}
        />
      )}
    </Logged>
  );
}
