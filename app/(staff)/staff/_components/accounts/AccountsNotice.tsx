"use client";

import { useState } from "react";
import Notice from "../ui/Notice";
import { accountsCopy } from "./copy";

/**
 * Just after a removal on the accounts page: what it leaves them, in a
 * Notice, till its × closes it. Nothing otherwise.
 */
export default function AccountsNotice({ notice }: { notice: string }) {
  const [open, setOpen] = useState(true);
  return (
    <span role="status">
      {notice === "removed" && open && (
        <Notice close={accountsCopy.accounts.closeRemoved} onClose={() => setOpen(false)}>
          {accountsCopy.accounts.removeNote}
        </Notice>
      )}
    </span>
  );
}
