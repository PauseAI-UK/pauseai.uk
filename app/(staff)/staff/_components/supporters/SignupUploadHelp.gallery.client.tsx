"use client";

// SignupUploadHelp's example, which opens and closes (SignupUploadHelp.gallery.tsx).
import { useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import SignupUploadHelp, { SignupColumnNames } from "./SignupUploadHelp";

/** What the file needs, with its button opening and closing the full list. */
export function SignupUploadHelpExample() {
  const [open, setOpen] = useState(false);
  const organisation = useOrganisation();
  return (
    <>
      <SignupUploadHelp open={open} onToggle={() => setOpen(!open)} />
      {open && <SignupColumnNames organisation={organisation} />}
    </>
  );
}
