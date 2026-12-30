"use client";

import { useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { Checkbox } from "@/components/ui/Controls";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { kept, type Permission } from "@/lib/accounts/permissions";
import type { AccountRefusal } from "@/lib/accounts/staff-accounts.server";
import type { FormResult } from "@/lib/form-result";
import { treeOf } from "@/lib/organisations";
import { Card } from "../ui/Grid";
import { Refusal, ResultForm } from "../ui/ResultForm";
import { shellCopy } from "../shell/copy";
import styles from "./AccountPermissions.module.css";
import { accountsCopy } from "./copy";

/**
 * What a staff member can open, a card of their page, for an admin, laid
 * out like the sidebar, with the sections and parts the organisation has
 * (treeOf()): a tick on each section's heading, which opens every
 * part in it, a part added later too, and under it, set in, a tick for each
 * of its parts, in a group named by the section, as a part may share its
 * section's name. While a section is ticked its parts show ticked and can't
 * be changed. Then Save, off till the ticks differ from what's saved, which
 * sends their address and "permission:<id>" for each section and part
 * ticked. One that's refused says why under Save (the last admin, or the
 * last on All for a part), with the ticks as they were left.
 */
export default function AccountPermissions({
  email,
  permissions,
  save,
}: {
  email: string;
  permissions: Permission[];
  save: (form: FormData) => Promise<FormResult<AccountRefusal>>;
}) {
  const copy = accountsCopy.account;
  const tree = treeOf(useOrganisation());
  const [ticked, setTicked] = useState<readonly Permission[]>(permissions);
  const changed = kept(ticked).join() !== kept(permissions).join();
  const toggle = (one: Permission, on: boolean) =>
    setTicked(on ? [...ticked, one] : ticked.filter((each) => each !== one));
  return (
    <Card title={copy.permissionsTitle} id="permissions">
      <ResultForm
        key={permissions.join()}
        action={save}
        says={{ "last-admin": accountsCopy.accounts.lastAdmin, last: accountsCopy.accounts.lastOnAll }}
        className={styles.form}
      >
        <input type="hidden" name="email" value={email} />
        <div className={styles.tree}>
          {tree.map(({ id: section, parts }) => {
            const whole = ticked.includes(section);
            return (
              <div key={section} className={styles.section}>
                <Checkbox name={`permission:${section}`} checked={whole} onChange={(on) => toggle(section, on)}>
                  <strong>{shellCopy.nav.sections[section]}</strong>
                </Checkbox>
                <div className={styles.parts} role="group" aria-label={shellCopy.nav.sections[section]}>
                  {parts.map(({ id }) => (
                    <Checkbox
                      key={id}
                      name={whole ? undefined : `permission:${id}`}
                      checked={whole || ticked.includes(id)}
                      disabled={whole}
                      onChange={(on) => toggle(id, on)}
                    >
                      {shellCopy.nav.parts[id]}
                    </Checkbox>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <SubmitButton variant="primary" size="small" fit disabled={!changed}>
          {accountsCopy.accounts.save}
        </SubmitButton>
        <Refusal />
      </ResultForm>
    </Card>
  );
}
