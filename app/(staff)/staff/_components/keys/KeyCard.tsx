import { Field } from "@/components/ui/Field";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import { variableOf, type KeyService } from "@/lib/organisation-keys";
import type { Organisation } from "@/lib/organisations";
import type { KeyCheck } from "@/lib/server/key-checks.server";
import type { KeySource } from "@/lib/server/organisation-keys.server";
import { staffTime } from "@/lib/staff-time";
import { Card } from "../ui/Grid";
import { RefusedTextInput, Refusal, ResultForm } from "../ui/ResultForm";
import { StaffSentence } from "../ui/StaffMember";
import Strip from "../ui/Strip";
import { keysCopy } from "./copy";

/** What the Keys page shows of one service's key: where it comes from, and what asking the service with it came to. */
export type KeyView = { service: KeyService; source: KeySource; check?: KeyCheck };

/** The action that keeps a pasted key. */
export type PasteKey = (form: FormData) => Promise<FormResult<"blank">>;

/** Whether a key works, as a strip: green if the service answered, red if not; nothing for a key there's no asking about. */
function Works({ check }: { check?: KeyCheck }) {
  if (!check) return null;
  if (check.works) return <Strip tone="green">{keysCopy.works(check.said)}</Strip>;
  const { fails } = keysCopy;
  const said = check.kind === "unauthorised" || check.kind === "rate-limited" ? fails[check.kind] : fails.other;
  return <Strip tone="red">{said}</Strip>;
}

/**
 * One service's card on the Keys page: what its key is for, where the
 * organisation's comes from and whether it works, and a box to paste a
 * new one into, which never shows the one kept.
 */
export default function KeyCard({
  view,
  organisation,
  paste,
}: {
  view: KeyView;
  organisation: Organisation;
  paste: PasteKey;
}) {
  const words = keysCopy.services[view.service];
  const { source } = view;
  const id = `key-${view.service}`;
  return (
    <Card span={3} title={words.name} id={id}>
      <p>{words.for}</p>
      {source.from === "pasted" ? (
        <p>
          <StaffSentence
            words={(who) => keysCopy.source.pasted(who, staffTime(source.at, organisation))}
            email={source.by}
          />
        </p>
      ) : source.from === "environment" ? (
        <p>{keysCopy.source.environment(variableOf(view.service))}</p>
      ) : (
        <Strip tone="amber">{keysCopy.source.none}</Strip>
      )}
      <Works check={view.check} />
      <ResultForm action={paste} says={keysCopy.refused} stack>
        <input type="hidden" name="service" value={view.service} />
        <Field label={source.from === "none" ? keysCopy.paste.label : keysCopy.paste.replace}>
          <RefusedTextInput name="key" type="password" autoComplete="off" wrong={["blank"]} />
        </Field>
        <Refusal />
        <div>
          <SubmitButton variant="primary" size="small">
            {keysCopy.paste.save}
          </SubmitButton>
        </div>
      </ResultForm>
    </Card>
  );
}
