"use client";

import type { ChangeEvent } from "react";
import { Field, Hint } from "@/components/ui/Field";
import { useOrganisation } from "@/components/layout/Organisation";
import { addressOf } from "@/lib/organisation-names";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { RefusedTextInput } from "./ResultForm";
import forms from "./StaffForms.module.css";

/**
 * A new thing's slug, sent as `slug`, as the end of its public web address:
 * labelled Public URL, the organisation's address and `path` fixed before the box,
 * so what's typed reads as the address it makes. `wrong`, the refusals that
 * mark it, and `hint` under it.
 */
export default function PublicUrlField({
  path,
  value,
  onChange,
  wrong,
  hint,
}: {
  path: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  wrong: string[];
  hint: string;
}) {
  const host = addressOf(useOrganisation());
  return (
    <div className={forms.narrow}>
      <Field label={staffVocabulary.publicUrl}>
        <RefusedTextInput name="slug" before={`${host}${path}`} value={value} onChange={onChange} wrong={wrong} />
      </Field>
      <Hint>{hint}</Hint>
    </div>
  );
}
