import { signMetadata, SignRoute, type SignParams } from "../../../../_components/open-letter/letter-pages";

export const metadata = signMetadata("cambridge");

/** Confirming a signature on the open letter to Cambridge, from the link we emailed. */
export default function SignCambridgeLetterPage({ params }: SignParams) {
  return <SignRoute name="cambridge" params={params} />;
}
