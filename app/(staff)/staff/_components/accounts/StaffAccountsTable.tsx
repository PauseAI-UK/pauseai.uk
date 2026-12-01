"use client";

import { type FormEvent, useState } from "react";
import { buttonClass } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Controls";
import { FieldError } from "@/components/ui/Field";
import Table from "@/components/ui/Table";
import Tag from "@/components/ui/Tag";
import { ACCOUNTS_LIST, accountHref, type AccountSort } from "@/lib/accounts/list-search";
import { isStaffEmail, type Permission } from "@/lib/accounts/permissions";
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
import { emailCopy } from "../email/copy";

/** Add staff's form: it goes on to the new account's page, or back to say why it was refused, so it answers no refusal. */
type Action = (form: FormData) => Promise<FormResult<never>>;

/** The form an account is added with: its address, and no permissions. */
function accountForm(email: string, permissions: readonly Permission[]): FormData {
  const form = new FormData();
  form.set("email", email);
  for (const permission of permissions) form.set(`permission:${permission}`, "on");
  return form;
}

/** Why an address typed to add can't be: not at pauseai.uk, or already in the table. */
type AddProblem = "not-pauseai" | "exists";

/**
 * The page's main button, Add staff, which opens a box with the address of
 * someone to add, and beside it Add, the box's main button, which gives
 * them an account at once, with no permissions, and goes to their page,
 * which sets more.
 * While the box is open, Add staff looks pressed (Button.module.css). An address not at pauseai.uk, or
 * in the table already, is refused here.
 */
export function AddStaff({ accounts, add }: { accounts: StaffAccount[]; add: Action }) {
  const [problem, setProblem] = useState<AddProblem>();
  const copy = accountsCopy.accounts;
  const address = (form: FormData) => String(form.get("email")).trim().toLowerCase();
  // Checked before the form is sent, so a refused address stays in the field to be put right.
  const check = (event: FormEvent<HTMLFormElement>) => {
    const email = address(new FormData(event.currentTarget));
    const found = !isStaffEmail(email) ? "not-pauseai" : accounts.some((a) => a.email === email) ? "exists" : undefined;
    setProblem(found);
    if (found) event.preventDefault();
  };
  const submit = (form: FormData) => add(accountForm(address(form), []));
  return (
    <Bubble
      id="add-staff"
      trigger={buttonClass({ variant: "primary", fit: true })}
      label={copy.addStaff}
      className={styles.addBubble}
    >
      <ResultForm action={submit} says={{}} onSubmit={check} aria-label={copy.addTitle} className={styles.add}>
        <label htmlFor="add-staff-email" className={styles.addLabel}>
          {copy.addLabel}
        </label>
        <div className={styles.addRow}>
          <TextInput
            id="add-staff-email"
            name="email"
            type="email"
            required
            placeholder={copy.addTitle}
            aria-invalid={problem !== undefined}
          />
          <SubmitButton variant="primary" size="small" fit>
            {copy.add}
          </SubmitButton>
        </div>
        {problem && (
          <FieldError announce="alert">{problem === "exists" ? copy.alreadyThere : copy.notPauseai}</FieldError>
        )}
        <Refusal />
      </ResultForm>
    </Bubble>
  );
}

/**
 * Every account, sorted by address or when last seen: its address, a link
 * to its page; the name from its Google account, if it's logged in with it; their permissions; the categories of notification they're
 * notified about; and when they were last seen. Under the rows, everyone
 * else at pauseai.uk, who can log in with no permissions.
 */
export default function StaffAccountsTable({
  accounts,
  sort,
}: {
  accounts: StaffAccount[];
  sort: SortSpec<AccountSort>;
}) {
  const copy = accountsCopy.accounts;
  const columns = copy.columns;
  const heading = (key: AccountSort, label: string) => (
    <SortHeading sortKey={key} current={sort} href={sortHref(ACCOUNTS_LIST.path, {}, ACCOUNTS_LIST.columns, sort, key)}>
      {label}
    </SortHeading>
  );
  const tags = (list: readonly string[], of: Record<string, string>, tone?: "blue") =>
    list.length ? (
      <span className={styles.tags}>
        {list.map((one) => (
          <Tag key={one} tone={tone}>
            {of[one]}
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
            <td>{tags(account.permissions, copy.names)}</td>
            <td>{tags(account.dealsWith, emailCopy.categories, "blue")}</td>
            <td>{account.lastSeenAt ? <When at={account.lastSeenAt} /> : copy.never}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>{copy.everyone}</td>
          <td colSpan={4}>
            <Muted>{copy.everyoneNote}</Muted>
          </td>
        </tr>
      </tfoot>
    </Table>
  );
}
