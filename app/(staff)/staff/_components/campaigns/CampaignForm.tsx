"use client";

import { staffVocabulary } from "@/lib/staff-vocabulary";
import { useOptimistic, useState } from "react";
import Actions from "@/components/ui/Actions";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Controls";
import { Field, Hint } from "@/components/ui/Field";
import type { Ask } from "@/lib/asks/records.server";
import type { FormResult } from "@/lib/form-result";
import type { EditableCampaign } from "@/lib/campaigns/made-campaigns.server";
import { suggestedSlug } from "@/lib/slugs";
import { DeleteTwice } from "../ui/DeleteTwice";
import Identified from "../ui/Identified";
import StaffLink from "../ui/StaffLink";
import Grid, { Card } from "../ui/Grid";
import { RefusedTextInput, Refusal, ResultForm } from "../ui/ResultForm";
import forms from "../ui/StaffForms.module.css";
import { mailingsCopy } from "../mailings/copy";
import { campaignsCopy } from "./copy";

const copy = campaignsCopy.campaignForm;

/**
 * Why saving a campaign is refused: no title, a slug that can't be one or is
 * taken, a change of ask once it has letters, or it's gone.
 */
export type CampaignSaveRefusal = "no-title" | "bad-slug" | "slug-taken" | "ask-fixed" | "gone";

/**
 * Adding a campaign staff make, or editing `campaign`: its title; a new
 * one's slug, which its title suggests until staff type their own, an old
 * one's shown under its title, as it stays; and the ask it puts, as an ask's
 * form is laid out. Its letter is written on its own
 * page, as any campaign's is. Save goes to the campaign's page; beside it,
 * Delete, pressed twice, while no letters have been written for it, or in
 * its place why not. Its ask is fixed once there are letters, as what they
 * answered is counted by it. A refusal says why under Save.
 */
export default function CampaignForm({
  campaign,
  asks,
  save,
  remove,
}: {
  campaign: EditableCampaign | null;
  asks: Ask[];
  save: (form: FormData) => Promise<FormResult<CampaignSaveRefusal>>;
  remove: (form: FormData) => Promise<FormResult<"in-use" | "gone">>;
}) {
  // Save, pending while it saves: it's outside the form, so SubmitButton can't tell.
  const [saving, setSaving] = useOptimistic(false);
  const [title, setTitle] = useState(campaign?.title ?? "");
  // What staff typed as the slug, or null while they've typed none and the title suggests it.
  const [slug, setSlug] = useState<string | null>(null);
  const formPath = campaign ? `/staff/campaigns/${campaign.slug}/edit` : "/staff/campaigns/new";
  return (
    <Grid>
      <Card span={3}>
        <ResultForm
          stack
          id="campaign-form"
          action={(form) => {
            setSaving(true);
            return save(form);
          }}
          says={copy.refusals}
        >
          {campaign && <input type="hidden" name="slug" value={campaign.slug} />}
          <Identified slug={campaign?.slug}>
            <Field label={copy.title} className={forms.narrow}>
              <RefusedTextInput
                name="title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={copy.titleExample}
                wrong={["no-title"]}
              />
            </Field>
          </Identified>
          {!campaign && (
            <div className={forms.narrow}>
              <Field label={copy.slug}>
                <RefusedTextInput
                  name="slug"
                  value={slug ?? suggestedSlug(title)}
                  onChange={(event) => setSlug(event.target.value)}
                  wrong={["bad-slug", "slug-taken"]}
                />
              </Field>
              <Hint>{copy.slugHint}</Hint>
            </div>
          )}
          {/* The ask, with its notes close under it, as a mailing's is, not a field's gap away. */}
          <div className={forms.narrow}>
            <Field label={copy.ask}>
              <Select name="ask" aria-label={copy.ask} defaultValue={campaign?.ask ?? ""} disabled={campaign?.askFixed}>
                <option value="">{mailingsCopy.mailingPages.noAsk}</option>
                {asks.map((ask) => (
                  <option key={ask.slug} value={ask.slug}>
                    {ask.title}
                  </option>
                ))}
              </Select>
            </Field>
            {campaign?.askFixed ? (
              <>
                {/* A select that's disabled sends nothing, so the ask it can't change goes as it is. */}
                <input type="hidden" name="ask" value={campaign.ask ?? ""} />
                <Hint>{copy.askFixed}</Hint>
              </>
            ) : (
              // Comes back here once the new ask is saved, to choose it.
              <Hint>
                <StaffLink href={`/staff/asks/new?${new URLSearchParams({ back: formPath })}`}>
                  {mailingsCopy.mailingPages.newAsk}
                </StaffLink>
              </Hint>
            )}
          </div>
          <Refusal />
        </ResultForm>
        {/* Save sends the form above by its id, beside Delete, which is a form of its own, as an ask's are. */}
        <Actions>
          <Button type="submit" form="campaign-form" variant="primary" fit pending={saving}>
            {copy.save}
          </Button>
          {campaign?.deletable && (
            <DeleteTwice
              name="slug"
              value={campaign.slug}
              label={copy.delete}
              again={staffVocabulary.deleteIt}
              action={remove}
              says={copy.refusals}
            />
          )}
        </Actions>
        {campaign && !campaign.deletable && <Hint>{copy.notDeletable}</Hint>}
      </Card>
    </Grid>
  );
}
