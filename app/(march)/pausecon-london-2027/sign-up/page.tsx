import type { Metadata } from "next";
import { connection } from "next/server";
import { PAUSECON_SIGN_UP_PATH, pauseConDaysTicked } from "@/lib/conferences/pausecon-london-2027";
import { pauseConIsOpen } from "@/lib/conferences/pausecon-london-2027.server";
import { pauseConSignupCopy as copy } from "@/lib/content/pausecon-signup";
import { pageMetadata } from "@/lib/metadata";
import { config } from "@/lib/server/config.server";
import PauseConSignUp from "../_components/PauseConSignUp";

export const metadata: Metadata = pageMetadata({
  title: copy.meta.title,
  description: copy.meta.description,
  path: PAUSECON_SIGN_UP_PATH,
});

/** PauseCon London 2027's sign-up form, which its page's buttons lead to, and each of its days, with that day ticked. */
export default async function PauseConSignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ day?: string | string[] }>;
}) {
  await connection();
  return (
    <main id="main">
      <PauseConSignUp
        open={await pauseConIsOpen()}
        ticked={pauseConDaysTicked((await searchParams).day)}
        turnstileSiteKey={config.turnstileSiteKey}
      />
    </main>
  );
}
