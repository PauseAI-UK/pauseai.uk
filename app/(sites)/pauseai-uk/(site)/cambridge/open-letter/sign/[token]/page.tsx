import { signMetadata, signPage, type SignParams } from "../../../../_components/open-letter/letter-pages";

export const metadata = signMetadata("cambridge");

/** Confirming a signature on the open letter to Cambridge, from the link we emailed. */
export default function SignCambridgeLetterPage(props: SignParams) {
  return signPage("cambridge", props);
}
