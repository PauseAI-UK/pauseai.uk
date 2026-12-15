"use client";

// SignupKindChoice's example, which can be clicked (SignupKindChoice.gallery.tsx).
import { useState } from "react";
import { SIGNUP_KINDS, type SignupKind } from "@/lib/supporters/signup-csv";
import SignupKindChoice from "./SignupKindChoice";

/** The choice of every kind, paper picked to start with. */
export function SignupKindChoiceExample() {
  const [kind, setKind] = useState<SignupKind>("paper");
  return <SignupKindChoice kinds={SIGNUP_KINDS} value={kind} onChange={setKind} />;
}
