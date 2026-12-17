"use client";

// SignupUploadHelp's example, which opens and closes (SignupUploadHelp.gallery.tsx).
import { useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import type { SignupKind } from "@/lib/supporters/signup-csv";
import SignupUploadHelp, { SignupColumnNames } from "./SignupUploadHelp";

/** What a file of `kind` needs, with its button opening and closing the full list: at the gallery's organisation, or `alliance`, Safe AI Alliance US. */
export function SignupUploadHelpExample({ kind, alliance }: { kind?: SignupKind; alliance?: boolean }) {
  const [open, setOpen] = useState(false);
  const here = useOrganisation();
  const organisation = alliance ? ALLIANCE_ORGANISATION : here;
  return (
    <>
      <SignupUploadHelp kind={kind} organisation={organisation} open={open} onToggle={() => setOpen(!open)} />
      {open && <SignupColumnNames kind={kind} organisation={organisation} />}
    </>
  );
}
