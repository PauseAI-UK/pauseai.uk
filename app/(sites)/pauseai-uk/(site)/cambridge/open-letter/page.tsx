import type { Metadata } from "next";
import { connection } from "next/server";
import { OPEN_LETTERS } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { pageMetadata } from "@/lib/metadata";
import { signaturesOn } from "@/lib/open-letters/records.server";
import { config } from "@/lib/server/config.server";
import { askToSignNow } from "../../_components/open-letter/actions";
import OpenLetterPage from "../../_components/open-letter/OpenLetterPage";

const letter = OPEN_LETTERS.cambridge;

export const metadata: Metadata = pageMetadata({
  title: copy.meta.title(letter.university),
  description: copy.meta.description(letter.university),
  path: letter.path,
});

/** PauseAI Cambridge's open letter to the University, with who has signed it so far. */
export default async function CambridgeOpenLetterPage() {
  await connection();
  return (
    <OpenLetterPage
      name="cambridge"
      signatures={await signaturesOn(letter)}
      turnstileSiteKey={config.turnstileSiteKey}
      ask={askToSignNow}
    />
  );
}
