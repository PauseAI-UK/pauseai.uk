"use client";

// AskForm's examples, which log a save or a delete (AskForm.gallery.tsx).
import { staffHref } from "@/lib/staff-links";
import { Logged, loggedDone } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import AskForm from "./AskForm";
import { exampleEditableAsk } from "./AsksList.examples";

/** An ask's form: a new one, one staff added, one answered, or one the code names; saves and deletes logged. */
export function AskFormExample({ ask }: { ask: "new" | "added" | "answered" | "named" }) {
  const asks = {
    new: null,
    added: exampleEditableAsk,
    answered: { ...exampleEditableAsk, kindFixed: true, deletable: false },
    named: {
      ...exampleEditableAsk,
      slug: "frontier-ai-letter",
      title: "Frontier AI letter",
      named: true,
      kindFixed: true,
      deletable: false,
    },
  };
  return (
    <Logged>
      {(log) => (
        <AskForm
          ask={asks[ask]}
          back={staffHref.asks}
          save={loggedDone(log, "save")}
          remove={loggedDone(log, "delete")}
        />
      )}
    </Logged>
  );
}
