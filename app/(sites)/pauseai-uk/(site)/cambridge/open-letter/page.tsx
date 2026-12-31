import { letterMetadata, LetterRoute, type LetterParams } from "../../_components/open-letter/letter-pages";

export const metadata = letterMetadata("cambridge");

/** PauseAI Cambridge's open letter to the University, with who has signed it so far. */
export default function CambridgeOpenLetterPage({ searchParams }: LetterParams) {
  return <LetterRoute name="cambridge" searchParams={searchParams} />;
}
