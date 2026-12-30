"use client";

import ConfirmSignature from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/ConfirmSignature";
import { exampleSignatures } from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/OpenLetter.examples";
import OpenLetterPage from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/OpenLetterPage";
import SignForm from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/SignForm";
import type { SigningAsked, SigningInput } from "@/lib/open-letters/open-letters";
import { cambridgeLetter } from "@/lib/content/pauseai-uk/open-letters/cambridge";

/** Answers the form that a link is on its way. */
const ask = (_: string, input: SigningInput): Promise<SigningAsked> => Promise.resolve({ ok: true, sent: input.email });

/** The whole page, with three signatures. */
export function OpenLetterPageExample() {
  return <OpenLetterPage name="cambridge" signatures={exampleSignatures} ask={ask} />;
}

/** The form, which answers that a link is on its way. */
export function SignFormExample() {
  return <SignForm name="cambridge" letter={cambridgeLetter} ask={ask} />;
}

/** The page an emailed link opens, for Jane, or for a link that no longer works. */
export function ConfirmSignatureExample({ works }: { works: boolean }) {
  return (
    <ConfirmSignature
      name="cambridge"
      letter={cambridgeLetter}
      token="example"
      request={works ? { name: "Jane Smith", showName: true } : null}
      sign={() => Promise.resolve({ ok: true, number: 65 })}
    />
  );
}
