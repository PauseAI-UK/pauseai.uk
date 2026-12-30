import type { Metadata } from "next";
import ProsePage from "@/components/ui/ProsePage";
import { OPEN_LETTERS } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { requestOf } from "@/lib/open-letters/records.server";
import { signNow } from "../../../../_components/open-letter/actions";
import ConfirmSignature from "../../../../_components/open-letter/ConfirmSignature";

const { university, path } = OPEN_LETTERS.cambridge;

export const metadata: Metadata = { title: copy.meta.title(university), robots: { index: false } };

type Params = { params: Promise<{ token: string }> };

/** Signing the open letter to Cambridge, from the link we emailed. */
export default async function SignCambridgeLetterPage({ params }: Params) {
  const { token } = await params;
  return (
    <ProsePage>
      <ConfirmSignature
        name="cambridge"
        letter={{ university, path }}
        token={token}
        request={await requestOf(OPEN_LETTERS.cambridge, token)}
        sign={signNow}
      />
    </ProsePage>
  );
}
