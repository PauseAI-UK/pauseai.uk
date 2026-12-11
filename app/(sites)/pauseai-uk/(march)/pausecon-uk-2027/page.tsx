import type { Metadata } from "next";
import { PAUSECON_PATH } from "@/lib/conferences/pausecon-uk-2027";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { pageMetadata } from "@/lib/metadata";
import PauseConAbout, { PauseConExpect } from "./_components/PauseConAbout";
import PauseConBar from "./_components/PauseConBar";
import PauseConHero from "./_components/PauseConHero";
import PauseConLogistics, { PauseConHowTo } from "./_components/PauseConLogistics";
import PauseConPhotos from "./_components/PauseConPhotos";
import PauseConProgramme from "./_components/PauseConProgramme";
import PauseConSpeakers, { PauseConQuestions } from "./_components/PauseConSpeakers";

export const metadata: Metadata = pageMetadata({
  title: copy.page.title,
  description: copy.page.description,
  path: PAUSECON_PATH,
});

/** PauseCon UK 2027's page: what it is, each day, the logistics and how to sign up, in the organisers' words. */
export default function PauseConPage() {
  return (
    <main id="main">
      <PauseConHero />
      <PauseConBar />
      <PauseConAbout />
      <PauseConPhotos />
      <PauseConExpect />
      <PauseConLogistics />
      <PauseConHowTo />
      <PauseConProgramme />
      <PauseConSpeakers />
      <PauseConQuestions />
    </main>
  );
}
