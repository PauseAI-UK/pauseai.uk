import type { Metadata } from "next";
import { connection } from "next/server";
import ProsePage from "@/components/ui/ProsePage";
import { OPEN_LETTERS, type OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { pageMetadata } from "@/lib/metadata";
import { SIGNED } from "@/lib/open-letters/open-letters";
import { linkWorks, signaturesOn } from "@/lib/open-letters/records.server";
import { config } from "@/lib/server/config.server";
import { askToSignNow, signNow } from "./actions";
import ConfirmSignature from "./ConfirmSignature";
import OpenLetterPage from "./OpenLetterPage";

// The two pages every open letter has, each letter's route a line or two on these.

/** What search engines and shared links show of a letter's page. */
export function letterMetadata(name: OpenLetterName): Metadata {
  const { university, path } = OPEN_LETTERS[name];
  return pageMetadata({ title: copy.meta.title(university), description: copy.meta.description(university), path });
}

/** The page's title for a link that signs a letter, which search engines are to leave out. */
export const signMetadata = (name: OpenLetterName): Metadata => ({
  title: copy.meta.title(OPEN_LETTERS[name].university),
  robots: { index: false },
});

export type LetterParams = { searchParams: Promise<{ [SIGNED]?: string }> };

/** Draws the letter called `name`, with who has signed it so far. */
export async function letterPage(name: OpenLetterName, { searchParams }: LetterParams) {
  await connection();
  return (
    <OpenLetterPage
      name={name}
      signatures={await signaturesOn(OPEN_LETTERS[name])}
      justSigned={SIGNED in (await searchParams)}
      turnstileSiteKey={config.turnstileSiteKey}
      ask={askToSignNow}
    />
  );
}

export type SignParams = { params: Promise<{ token: string }> };

/** Draws the page for confirming a signature on the letter called `name`, from the link we emailed. */
export async function signPage(name: OpenLetterName, { params }: SignParams) {
  const { token } = await params;
  const { university, path } = OPEN_LETTERS[name];
  return (
    <ProsePage>
      <ConfirmSignature
        name={name}
        letter={{ university, path }}
        token={token}
        works={await linkWorks(OPEN_LETTERS[name], token)}
        sign={signNow}
      />
    </ProsePage>
  );
}
