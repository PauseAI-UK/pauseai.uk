import { letterMetadata, letterPage, type LetterParams } from "../../_components/open-letter/letter-pages";

export const metadata = letterMetadata("cambridge");

/** PauseAI Cambridge's open letter to the University, with who has signed it so far. */
export default function CambridgeOpenLetterPage(props: LetterParams) {
  return letterPage("cambridge", props);
}
