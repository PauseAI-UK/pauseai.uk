import { Fragment, type ReactNode } from "react";
import { Muted } from "@/components/ui/Text";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { FieldChange } from "@/lib/field-changes";
import { houseWords } from "@/lib/politicians/copy";
import type { CampaignTitles } from "@/lib/server/audit.server";
import CampaignName from "../CampaignName";
import { DotParts } from "../ui/Logged";
import { politiciansCopy } from "./copy";

/** A field's name, in bold before its value; one with no name in the copy, as logged, with a capital. */
export function fieldLabel(key: string): string {
  return (
    politiciansCopy.fields[key as keyof typeof politiciansCopy.fields] ??
    staffVocabulary.logged.labels[key] ??
    key[0].toUpperCase() + key.slice(1)
  );
}

/**
 * A value as words: a house, a kind of problem, a status or a campaign by
 * its title (`titles`, or its slug for one since deleted), a mark on or
 * off; anything else as it is.
 */
function Value({ name, value, titles }: { name: string; value: unknown; titles: CampaignTitles }) {
  if (value === null) return <Muted>{staffVocabulary.logged.empty}</Muted>;
  if (name === "house") return <>{houseWords(String(value)) ?? String(value)}</>;
  if (name === "campaign") return <CampaignName slug={String(value)} title={titles[String(value)]} />;
  if (typeof value === "string") return <>{value}</>;
  // A mark, on or off.
  if (typeof value === "boolean") return <>{value ? staffVocabulary.logged.on : staffVocabulary.logged.off}</>;
  return <>{JSON.stringify(value)}</>;
}

/** A logged value as words, as Value shows it, for the audit log's own fields. */
export function fieldValue(name: string, value: unknown, titles: CampaignTitles): ReactNode {
  return <Value name={name} value={value} titles={titles} />;
}

/** What an edit changed: each field, before and after, a campaign by its title from `campaignTitles`. */
export function FieldChanges({
  changed,
  campaignTitles,
}: {
  changed: Record<string, FieldChange>;
  campaignTitles: CampaignTitles;
}) {
  return (
    <DotParts>
      {Object.entries(changed).map(([name, [before, after]]) => (
        <Fragment key={name}>
          <strong>{fieldLabel(name)}</strong> <Value name={name} value={before} titles={campaignTitles} /> →{" "}
          <Value name={name} value={after} titles={campaignTitles} />
        </Fragment>
      ))}
    </DotParts>
  );
}
