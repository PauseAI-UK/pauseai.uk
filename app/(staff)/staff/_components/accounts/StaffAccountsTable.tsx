"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { type FormEvent, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Controls";
import { FieldError } from "@/components/ui/Field";
import Table from "@/components/ui/Table";
import Tag from "@/components/ui/Tag";
import { ACCOUNTS_LIST, accountHref, type AccountSort } from "@/lib/accounts/list-search";
import { isStaffEmail } from "@/lib/accounts/permissions";
import type { FormResult } from "@/lib/form-result";
import { sortHref, type SortSpec } from "@/lib/staff-sort";
import type { StaffAccount } from "@/lib/accounts/staff-accounts.server";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Muted } from "@/components/ui/Text";
import { Refusal, ResultForm } from "../ui/ResultForm";
import SortHeading from "../ui/SortHeading";
import StaffLink from "../ui/StaffLink";
import StaffMember from "../ui/StaffMember";
import Bubble from "@/components/ui/Bubble";
import When from "../ui/When";
import styles from "./StaffAccountsTable.module.css";
import { accountsCopy } from "./copy";
import { inSidebarOrder, permissionName } from "./permission-names";

/** Add staff's form: it goes on to the new account's page, or back to say why it was refused, so it answers no refusal. */
type Action = (form: FormData) => Promise<FormResult<never>>;

/** The form an account is added with: its address. */
function accountForm(email: string): FormData {
  const form = new FormData();
  form.set("email", email);
  return form;
}

/** Why an address typed to add can't be: not at a staff domain, or already in the table. */
type AddProblem = "not-pauseai" | "exists";

/**
 * The page's main button, Add staff, which opens a box with the address of
 * someone to add, and beside it Add, the box's main button, which gives
 * them an account at once, with what a new account can open, and goes to
 * their page, which ticks more.
 * While the box is open, Add staff looks pressed (Button.module.css). An address not at a staff domain, or
 * in the table already, is refused here.
 */
export function AddStaff({ accounts, add }: { accounts: StaffAccount[]; add: Action }) {
  const [problem, setProblem] = useState<AddProblem>();
  const copy = accountsCopy.accounts;
  const { staffDomains } = useOrganisation();
  const address = (form: FormData) => String(form.get("email")).trim().toLowerCase();
  // Checked before the form is sent, so a refused address stays in the field to be put right.
  const check = (event: FormEvent<HTMLFormElement>) => {
    const email = address(new FormData(event.currentTarget));
    const found = !isStaffEmail(email, staffDomains)
      ? "not-pauseai"
      : accounts.some((a) => a.email === email)
        ? "exists"
        : undefined;
    setProblem(found);
    if (found) event.preventDefault();
  };
  const submit = (form: FormData) => add(accountForm(address(form)));
  return (
    <Bubble
      id="add-staff"
      trigger={buttonClass({ variant: "primary", fit: true })}
      label={copy.addStaff}
      className={styles.addBubble}
    >
      <ResultForm
        action={submit}
        says={{}}
        onSubmit={check}
        aria-label={copy.addTitle(staffDomains)}
        className={styles.add}
      >
        <label htmlFor="add-staff-email" className={styles.addLabel}>
          {copy.addLabel}
        </label>
        <div className={styles.addRow}>
          <TextInput
            id="add-staff-email"
            name="email"
            type="email"
            required
            placeholder={copy.addTitle(staffDomains)}
            aria-invalid={problem !== undefined}
          />
          <SubmitButton variant="primary" size="small" fit>
            {copy.add}
          </SubmitButton>
        </div>
        {problem && (
          <FieldError announce="alert">
            {problem === "exists" ? copy.alreadyThere : copy.notPauseai(staffDomains)}
          </FieldError>
        )}
        <Refusal />
      </ResultForm>
    </Bubble>
  );
}

/**
 * Every account, sorted by address or when last seen: its address, a link
 * to its page; the name from its Google account, if it's logged in with it; their permissions; the parts they're
 * notified about; and when they were last seen. Under the rows, everyone
 * else at each of the organisation's staff domains, who can log in and open
 * what a new account can.
 */
export default function StaffAccountsTable({
  accounts,
  sort,
}: {
  accounts: StaffAccount[];
  sort: SortSpec<AccountSort>;
}) {
  const organisation = useOrganisation();
  const copy = accountsCopy.accounts;
  const { staffDomains, newStaff } = useOrganisation();
  const columns = copy.columns;
  const heading = (key: AccountSort, label: string) => (
    <SortHeading sortKey={key} current={sort} href={sortHref(ACCOUNTS_LIST.path, {}, ACCOUNTS_LIST.columns, sort, key)}>
      {label}
    </SortHeading>
  );
  const tags = (list: readonly string[], tone?: "blue") =>
    list.length ? (
      <span className={styles.tags}>
        {inSidebarOrder(list).map((one) => (
          <Tag key={one} tone={tone}>
            {permissionName(one)}
          </Tag>
        ))}
      </span>
    ) : (
      <Muted>–</Muted>
    );
  return (
    <Table align="middle">
      <thead>
        <tr>
          {heading("email", columns.who)}
          <th>{columns.name}</th>
          <th>{columns.permissions}</th>
          <th>{columns.notifiedAbout}</th>
          {heading("lastSeen", columns.lastSeen)}
        </tr>
      </thead>
      <tbody>
        {accounts.map((account) => (
          <tr key={account.email}>
            <td>
              <StaffLink href={accountHref(account.email)} className={styles.who}>
                <StaffMember email={account.email} />
              </StaffLink>
            </td>
            <td>{account.name ?? <Muted>–</Muted>}</td>
            <td>{tags(account.permissions)}</td>
            <td>{tags(account.dealsWith, "blue")}</td>
            <td>{account.lastSeenAt ? <When organisation={organisation} at={account.lastSeenAt} /> : copy.never}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        {staffDomains.map((domain) => (
          <tr key={domain}>
            <td>{copy.everyone(domain)}</td>
            <td colSpan={4}>
              <Muted>{copy.everyoneNote(domain, newStaff.map(permissionName))}</Muted>
            </td>
          </tr>
        ))}
      </tfoot>
    </Table>
  );
}
