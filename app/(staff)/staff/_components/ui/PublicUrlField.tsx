"use client";

import type { ChangeEvent } from "react";
import { Field, Hint } from "@/components/ui/Field";
import { site } from "@/lib/content/site";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { RefusedTextInput } from "./ResultForm";
import forms from "./StaffForms.module.css";

/** The public site's address as visitors type it, with no https://. */
const HOST = new URL(site.url).host;

/**
 * A new thing's slug, sent as `slug`, as the end of its public web address:
 * labelled Public URL, the site's address and `path` fixed before the box,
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
  return (
    <div className={forms.narrow}>
      <Field label={staffVocabulary.publicUrl}>
        <RefusedTextInput name="slug" before={`${HOST}${path}`} value={value} onChange={onChange} wrong={wrong} />
      </Field>
      <Hint>{hint}</Hint>
    </div>
  );
}
