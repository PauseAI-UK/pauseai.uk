"use client";

import { createContext, use, useState, type ReactNode } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { Decided, PlaceDecision } from "@/lib/conferences/waiting";
import { Refusal, ResultForm } from "../ui/ResultForm";
import Alert from "../ui/Alert";
import { conferencesCopy } from "./copy";
import styles from "./PlaceReview.module.css";

const copy = conferencesCopy.review;

/** What Approve and Decline send, for a place or a bed. */
export type DecideAction = (form: FormData) => Promise<FormResult<"gone" | "luma" | "no-form">>;

/** Tells the review what was just decided. */
const Said = createContext<(decided: Decided) => void>(() => undefined);

/**
 * Around a conference's review: at its top, once staff have decided
 * something, a green Alert that says what, and who has emailed the person
 * about it, read out; the latest decision's, kept while the review brings
 * the next person up, until they leave the page.
 */
export function Decisions({ children }: { children: ReactNode }) {
  const [decided, setDecided] = useState<Decided>();
  return (
    <Said value={setDecided}>
      {decided && <Alert tone="green">{copy.decided[decided.what][decided.decision](decided.name)}</Alert>}
      {children}
    </Said>
  );
}

/**
 * Approve and Decline, each its own form, as staff press each one they
 * mean: for a place or a bed (`what`) of `name`'s, by the hidden fields
 * `fields`, sent to `decide`. Done, it tells the review (Decisions). Not
 * `approvable`, as for a bed at a conference with no nights form, Approve
 * can't be pressed.
 */
export function Decide({
  name,
  what,
  fields,
  decide,
  approvable = true,
}: {
  name: string;
  what: Decided["what"];
  fields: Record<string, string | number>;
  decide: DecideAction;
  approvable?: boolean;
}) {
  const said = use(Said);
  const buttons: [PlaceDecision, "primary" | "ghost"][] = [
    ["approved", "primary"],
    ["declined", "ghost"],
  ];
  return (
    <span className={styles.buttons}>
      {buttons.map(([decision, variant]) => (
        <ResultForm
          key={decision}
          action={decide}
          says={{ ...copy.refused, ...(what === "bed" && { gone: copy.bedGone }), "no-form": copy.noForm }}
          atTop={["gone"]}
          done={() => said({ name, what, decision })}
        >
          {Object.entries(fields).map(([field, value]) => (
            <input key={field} type="hidden" name={field} value={value} />
          ))}
          <input type="hidden" name="decision" value={decision} />
          <SubmitButton variant={variant} disabled={decision === "approved" && !approvable}>
            {copy.decide[decision]}
          </SubmitButton>
          <Refusal />
        </ResultForm>
      ))}
    </span>
  );
}
