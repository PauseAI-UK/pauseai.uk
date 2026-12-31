import { signMetadata, SignRoute, type SignParams } from "../../../../_components/open-letter/letter-pages";

export const metadata = signMetadata("oxford");

/** Confirming a signature on the open letter to Oxford, from the link we emailed. */
export default function SignOxfordLetterPage({ params }: SignParams) {
  return <SignRoute name="oxford" params={params} />;
}
