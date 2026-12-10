"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { useState } from "react";
import Actions from "@/components/ui/Actions";
import { Checkbox } from "@/components/ui/Controls";
import { Field, FieldSet, Hint } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Muted } from "@/components/ui/Text";
import { conferencePath, nightDate, nightsToOffer } from "@/lib/conferences/conferences";
import type { EditableConference, EventChoice } from "@/lib/conferences/records.server";
import type { FormResult } from "@/lib/form-result";
import { staffStart, staffDay } from "@/lib/staff-time";
import Empty from "../ui/Empty";
import Grid, { Card } from "../ui/Grid";
import Identified from "../ui/Identified";
import PublicUrlField from "../ui/PublicUrlField";
import { useSuggestedSlug } from "../ui/useSuggestedSlug";
import { RefusedTextInput, Refusal, ResultForm } from "../ui/ResultForm";
import forms from "../ui/StaffForms.module.css";
import { conferencesCopy } from "./copy";

const copy = conferencesCopy.conferenceForm;

/** Why saving a conference is refused: no name, a slug that can't be one or is taken, or it's gone. */
export type ConferenceSaveRefusal = "no-name" | "bad-slug" | "slug-taken" | "gone";

/** `values` with `value` among them, or not (`on`). */
const withValue = (values: readonly string[], value: string, on: boolean) =>
  on ? [...values, value] : values.filter((one) => one !== value);

/**
 * Adding a conference, or editing `conference`: its name; a new one's
 * slug, which its name suggests until staff type their own, an old one's
 * shown under its name, as it stays; a tick box for each of `events`, with
 * what to set on Luma for each; and a tick box for each night it can offer
 * beds for, from the night before the first event ticked to the night of
 * the last (nightsToOffer), so none until an event is ticked. A night no
 * longer offered isn't sent. A refusal says why under Save.
 */
export default function ConferenceForm({
  conference,
  events,
  save,
}: {
  conference: EditableConference | null;
  events: EventChoice[];
  save: (form: FormData) => Promise<FormResult<ConferenceSaveRefusal>>;
}) {
  const organisation = useOrganisation();
  const [name, setName] = useState(conference?.name ?? "");
  const slug = useSuggestedSlug(name);
  const [chosen, setChosen] = useState<readonly string[]>(conference?.events ?? []);
  const [nights, setNights] = useState<readonly string[]>(conference?.nights ?? []);
  const offered = nightsToOffer(
    events.filter((event) => chosen.includes(event.id)).map((event) => event.startAt),
    conference?.nights ?? [],
    organisation,
  );
  return (
    <Grid>
      <Card span={3}>
        <ResultForm stack action={save} says={copy.refusals} atTop={["gone"]}>
          {conference && <input type="hidden" name="id" value={conference.id} />}
          <Identified slug={conference?.slug}>
            <Field label={copy.name} className={forms.narrow}>
              <RefusedTextInput
                name="name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  slug.renamed();
                }}
                placeholder={copy.nameExample}
                wrong={["no-name"]}
              />
            </Field>
          </Identified>
          {!conference && (
            <PublicUrlField
              path={conferencePath({ slug: "" })}
              value={slug.slug}
              onChange={(event) => slug.type(event.target.value)}
              wrong={["bad-slug", "slug-taken"]}
              hint={copy.slugHint}
            />
          )}
          <div>
            <FieldSet label={copy.events}>
              {events.length === 0 && <Empty>{copy.noEvents}</Empty>}
              {events.map((event) => (
                <Checkbox
                  key={event.id}
                  name="events"
                  value={event.id}
                  checked={chosen.includes(event.id)}
                  onChange={(on) => setChosen(withValue(chosen, event.id, on))}
                >
                  {event.name} <Muted>{staffStart(event.startAt, organisation)}</Muted>
                </Checkbox>
              ))}
            </FieldSet>
            <Hint>{copy.reminders}</Hint>
          </div>
          <div>
            <FieldSet label={copy.nights}>
              {offered.length === 0 && <Empty>{copy.nightsNeedEvents}</Empty>}
              {offered.map((night) => (
                <Checkbox
                  key={night}
                  name="nights"
                  value={night}
                  checked={nights.includes(night)}
                  onChange={(on) => setNights(withValue(nights, night, on))}
                >
                  {staffDay(nightDate(night), organisation)}
                </Checkbox>
              ))}
            </FieldSet>
            <Hint>{copy.nightsHint}</Hint>
          </div>
          <Actions>
            <SubmitButton variant="primary" fit>
              {copy.save}
            </SubmitButton>
          </Actions>
          <Refusal />
        </ResultForm>
      </Card>
    </Grid>
  );
}
