import type { Organisation } from "@/lib/organisations";
import { ADDED_BY_LOGIN } from "@/lib/accounts/permissions";
import type { AccountRefusal, StaffAccount } from "@/lib/accounts/staff-accounts.server";
import type { FormResult } from "@/lib/form-result";
import { staffDate } from "@/lib/staff-time";
import { Card } from "../ui/Grid";
import { DeleteTwice } from "../ui/DeleteTwice";
import { StaffSentence } from "../ui/StaffMember";
import When from "../ui/When";
import styles from "./AccountFacts.module.css";
import { accountsCopy } from "./copy";

/**
 * A staff member's account, a card of their page, for an admin: when it was
 * added and by whom, or that its first login made it; when it last logged
 * in; since when its Gmail is connected, if it is; then Remove, pressed
 * twice, which says under it why if it's refused.
 */
export default function AccountFacts({
  account,
  remove,
  organisation,
}: {
  account: StaffAccount;
  remove: (form: FormData) => Promise<FormResult<AccountRefusal>>;
  organisation: Organisation;
}) {
  const copy = accountsCopy.account;
  const words = accountsCopy.accounts;
  return (
    <Card look="aside" title={copy.accountTitle} id="account">
      <ul className={styles.facts}>
        <li>
          {copy.added(staffDate(account.addedAt, organisation))}{" "}
          {account.addedBy === ADDED_BY_LOGIN ? (
            words.addedByLogin
          ) : (
            <StaffSentence words={words.addedBy} email={account.addedBy} />
          )}
        </li>
        <li>
          {copy.lastLogin}{" "}
          {account.lastLoginAt ? <When organisation={organisation} at={account.lastLoginAt} /> : words.never}
        </li>
        {account.gmailConnectedAt && <li>{copy.gmail(staffDate(account.gmailConnectedAt, organisation))}</li>}
      </ul>
      <DeleteTwice
        name="email"
        value={account.email}
        label={copy.remove}
        again={copy.removeAgain}
        action={remove}
        says={{ "last-admin": words.lastAdmin, last: words.lastOnAll }}
      />
    </Card>
  );
}
