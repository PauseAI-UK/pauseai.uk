"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { useOptimistic, useState } from "react";
import Actions from "@/components/ui/Actions";
import { Button } from "@/components/ui/Button";
import { Segmented, TextInput } from "@/components/ui/Controls";
import DatePicker from "@/components/ui/DatePicker";
import { Field, FieldError, Hint } from "@/components/ui/Field";
import { ASK_STATUSES, askSlug, type AskKind } from "@/lib/asks/asks";
import type { Ask, AskRefusal } from "@/lib/asks/records.server";
import type { FormResult } from "@/lib/form-result";
import { AskPreview } from "./AskLine";
import AskKindIcon from "./AskKindIcon";
import { DeleteTwice } from "../ui/DeleteTwice";
import Identified from "../ui/Identified";
import Grid, { Card } from "../ui/Grid";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./AskForm.module.css";
import forms from "../ui/StaffForms.module.css";
import { asksCopy } from "@/lib/asks/copy";

const copy = asksCopy.asks;

/** An ask to edit, with whether the code names it, its kind can change, and it can be deleted. */
export type EditableAsk = Ask & { named: boolean; kindFixed: boolean; deletable: boolean };

/**
 * What the form's Save and Delete do (asks/actions.ts): each goes to another
 * page, or answers why not, which the form says in place, or for an ask
 * deleted meanwhile, at the top of the page.
 */
type FormAction = (form: FormData) => Promise<FormResult<AskRefusal>>;

/** The refusals said at the top of the page, as the ask the form is for is gone. */
const AT_TOP = ["gone"] as const;

/**
 * Adding an ask, or editing `ask`, beside it as it will show on a
 * politician's page, changing as it's typed. The kind comes first, and the
 * rest is asked in its words: which letter or event, an example of how to
 * name it, when, and where to find it. Under it, Save,
 * which goes back to `back`, and beside it Delete, pressed twice, only
 * while nothing refers to the ask and the code doesn't name it. Its slug is
 * said, not changed; its kind is fixed once politicians have answered it.
 * A save that's refused says why at the form's foot, over Save, with what
 * was typed still there, and a delete under Delete.
 */
export default function AskForm({
  ask,
  back,
  save,
  remove,
}: {
  ask: EditableAsk | null;
  back: string;
  save: FormAction;
  remove: FormAction;
}) {
  const organisation = useOrganisation();
  const [kind, setKind] = useState(ask?.kind ?? "letter");
  const [title, setTitle] = useState(ask?.title ?? "");
  const [date, setDate] = useState(ask?.date ?? "");
  const [url, setUrl] = useState(ask?.url ?? "");
  // Save, pending while it saves: it's outside the form, so SubmitButton can't tell.
  const [saving, setSaving] = useOptimistic(false);
  const words = copy.byKind[kind];
  // A link that isn't a whole one, which the server would refuse (askFrom).
  const badLink = Boolean(url) && !url.startsWith("https://");
  return (
    <>
      <div className={styles.form}>
        <Grid>
          <Card span={3}>
            <ResultForm
              stack
              id="ask-form"
              action={(form) => {
                setSaving(true);
                return save(form);
              }}
              says={copy.refusals}
              atTop={AT_TOP}
            >
              <input type="hidden" name="back" value={back} />
              {ask && <input type="hidden" name="slug" value={ask.slug} />}
              <Field label={copy.fields.kind}>
                <Segmented
                  label={copy.fields.kind}
                  options={Object.keys(ASK_STATUSES).map((one) => ({
                    value: one as AskKind,
                    label: copy.kinds[one],
                    icon: <AskKindIcon kind={one as AskKind} />,
                  }))}
                  value={kind}
                  onChange={setKind}
                  disabled={ask?.kindFixed}
                />
              </Field>
              <input type="hidden" name="kind" value={kind} />
              {ask?.kindFixed && <Hint>{copy.kindFixed}</Hint>}
              {/* The title, and under it the slug it gives a new ask, or an ask's own, which doesn't change. */}
              <Identified slug={ask ? ask.slug : title.trim() ? askSlug(title, date || null) : undefined}>
                <Field label={words.title}>
                  <TextInput
                    name="title"
                    required
                    value={title}
                    placeholder={words.titleExample}
                    onChange={(event) => setTitle(event.target.value)}
                  />
                </Field>
              </Identified>
              <Field label={words.date} className={forms.short}>
                <DatePicker name="date" value={date} onChange={setDate} clearable />
              </Field>
              <Field label={words.url}>
                <TextInput
                  name="url"
                  value={url}
                  placeholder="https://"
                  onChange={(event) => setUrl(event.target.value)}
                  aria-invalid={badLink}
                  aria-describedby={badLink ? "ask-link-error" : undefined}
                />
              </Field>
              {badLink && <FieldError id="ask-link-error">{copy.badLink}</FieldError>}
              <Refusal />
            </ResultForm>
            <Actions>
              <Button
                type="submit"
                form="ask-form"
                variant="primary"
                fit
                disabled={!title.trim() || !date || badLink}
                pending={saving}
              >
                {copy.save}
              </Button>
              {ask?.deletable && (
                <DeleteTwice
                  name="slug"
                  value={ask.slug}
                  label={copy.delete}
                  again={staffVocabulary.deleteIt}
                  action={remove}
                  says={copy.refusals}
                  atTop={AT_TOP}
                />
              )}
            </Actions>
            {ask && !ask.deletable && <Hint>{ask.named ? copy.named : copy.notDeletable}</Hint>}
          </Card>
          <Card span={3} look="aside" title={copy.previewTitle} id="ask-preview">
            <AskPreview
              organisation={organisation}
              ask={{
                slug: ask?.slug ?? "",
                kind,
                title: title || words.titleExample,
                date: date || null,
                url: url || null,
              }}
            />
          </Card>
        </Grid>
      </div>
    </>
  );
}
