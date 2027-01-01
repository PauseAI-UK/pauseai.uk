import { letterMetadata, letterPage, type LetterParams } from "../../_components/open-letter/letter-pages";

export const metadata = letterMetadata("oxford");

/** PauseAI Oxford's open letter to the University, with who has signed it so far. */
export default function OxfordOpenLetterPage(props: LetterParams) {
  return letterPage("oxford", props);
}
