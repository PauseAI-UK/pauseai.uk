"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/Controls";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { held, PERMISSIONS, type Permission } from "@/lib/accounts/permissions";
import type { FormResult } from "@/lib/form-result";
import { Card } from "../ui/Grid";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./AccountPermissions.module.css";
import { accountsCopy } from "./copy";

/**
 * A staff member's permissions, a card of their page, for an admin: a tick
 * for each, with what it opens under it, then Save, off till the ticks
 * differ from what's saved, which sends their address and
 * "permission:<name>" for each ticked. Admin brings every other with it
 * (held()), so while it's ticked the others show ticked and can't be
 * unticked. Saving goes back to the page, which says why if it was refused
 * (the last admin).
 */
export default function AccountPermissions({
  email,
  permissions,
  save,
}: {
  email: string;
  permissions: Permission[];
  save: (form: FormData) => Promise<FormResult<never>>;
}) {
  const copy = accountsCopy.accounts;
  const [ticked, setTicked] = useState<readonly Permission[]>(permissions);
  const changed = PERMISSIONS.some((permission) => ticked.includes(permission) !== permissions.includes(permission));
  return (
    <Card title={accountsCopy.account.permissionsTitle} id="permissions">
      <ResultForm key={permissions.join()} action={save} says={{}} className={styles.form}>
        <input type="hidden" name="email" value={email} />
        {PERMISSIONS.map((permission) => (
          <div key={permission} className={styles.permission}>
            <Checkbox
              name={`permission:${permission}`}
              checked={held(ticked).includes(permission)}
              disabled={permission !== "admin" && ticked.includes("admin")}
              onChange={(on) => setTicked(PERMISSIONS.filter((p) => (p === permission ? on : ticked.includes(p))))}
            >
              {copy.names[permission]}
            </Checkbox>
            <span className={styles.opens}>{copy.opens[permission]}</span>
          </div>
        ))}
        <SubmitButton variant="primary" size="small" fit disabled={!changed}>
          {copy.save}
        </SubmitButton>
        <Refusal />
      </ResultForm>
    </Card>
  );
}
