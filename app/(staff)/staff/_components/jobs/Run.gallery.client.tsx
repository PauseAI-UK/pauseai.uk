"use client";

// Run's examples, which log what's pressed (Run.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import Run from "./Run";
import { exampleHeldImport } from "./RunList.examples";
import { Logged, loggedDone } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";

/** An MP sync held for a decision: apply and discard log what they'd send. */
export function HeldImportExample() {
  return (
    <Logged>
      {(log) => (
        <Run organisation={DEFAULT_ORGANISATION} run={exampleHeldImport} decide={loggedDone(log, "decide")} open />
      )}
    </Logged>
  );
}
