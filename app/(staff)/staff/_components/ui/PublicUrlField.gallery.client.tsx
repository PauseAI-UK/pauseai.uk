"use client";

import { useState } from "react";
import PublicUrlField from "./PublicUrlField";
import { Refusal, ResultForm } from "./ResultForm";
import StaffPage from "./StaffPage";

/** A Public URL field that can be typed into, in a form that sends nowhere. */
export function PublicUrlFieldExample() {
  const [slug, setSlug] = useState("back-the-bill");
  return (
    <StaffPage as="div">
      <ResultForm action={async () => ({ ok: true })} says={{}}>
        <PublicUrlField
          path="/campaigns/"
          value={slug}
          onChange={(event) => setSlug(event.target.value)}
          wrong={[]}
          hint="This is used in the campaign's web address. It can't be changed later."
        />
        <Refusal />
      </ResultForm>
    </StaffPage>
  );
}
