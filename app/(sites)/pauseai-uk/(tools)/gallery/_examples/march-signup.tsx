// The marches' pages, the next march's sign-up and a past march's record
// (app/(sites)/_components/), each in the sub-site's frame,
// which gives it its type and colours.
import type { ReactNode } from "react";
import { m } from "@/app/(sites)/_components/classes";
import HeroFacts, { HeroFact } from "@/app/(sites)/_components/HeroFacts";
import HeroFilm from "@/app/(sites)/pauseai-uk/(march)/_components/HeroFilm";
import HeroPhoto from "@/app/(sites)/_components/HeroPhoto";
import { CASE, DAY, DEMAND, HERO, PHOTOS } from "@/app/(sites)/pauseai-uk/(march)/_components/march-words";
import MarchOver from "@/app/(sites)/pauseai-uk/(march)/_components/MarchOver";
import MarchSignupFrame from "@/app/(sites)/_components/MarchSignupFrame";
import MarchSignups from "@/app/(sites)/_components/MarchSignups";
import Marker from "@/app/(sites)/_components/Marker";
import PastHero from "@/app/(sites)/pauseai-uk/(march)/_components/PastHero";
import SignupCount from "@/app/(sites)/_components/SignupCount";
import SignupCase from "@/app/(sites)/_components/SignupCase";
import SignupDay from "@/app/(sites)/_components/SignupDay";
import SignupDemand from "@/app/(sites)/_components/SignupDemand";
import SignupGoing from "@/app/(sites)/_components/SignupGoing";
import SignupHero from "@/app/(sites)/_components/SignupHero";
import SignupPhotos from "@/app/(sites)/_components/SignupPhotos";
import SignupRegistered from "@/app/(sites)/pauseai-uk/(march)/_components/SignupRegistered";
import SignupTurnout from "@/app/(sites)/pauseai-uk/(march)/_components/SignupTurnout";
import { march, novemberMarch } from "@/lib/content/pauseai-uk/march";
import { treatyHeroPhotos, treatyLaw, treatyPress, treatyStaircasePhotos } from "@/lib/content/ai-treaty-now/march";
import HeroPhotos from "@/app/(sites)/ai-treaty-now/_components/HeroPhotos";
import TreatyHeader from "@/app/(sites)/ai-treaty-now/_components/TreatyHeader";
import TreatyHero from "@/app/(sites)/ai-treaty-now/_components/TreatyHero";
import TreatyMarching from "@/app/(sites)/ai-treaty-now/_components/TreatyMarching";
import TreatyProse from "@/app/(sites)/ai-treaty-now/_components/TreatyProse";
import { exampleSettings } from "@/app/(sites)/_components/contact-preferences/EmailSettings.examples";
import { TREATY_ORGANISATION } from "@/lib/organisations";
import { EmailSettingsExample, SettingsStartExample } from "./email-settings.client";
import treaty from "@/app/(sites)/ai-treaty-now/treaty.module.css";
import type { Group } from "../_components/types";
import SignupDone from "@/app/(sites)/_components/SignupDone";
import {
  ShareCardExample,
  SignupFormExample,
  SignupRegisterExample,
  TreatyRegisterFormExample,
} from "./march-signup.client";

const inFrame = (children: ReactNode) => <MarchSignupFrame>{children}</MarchSignupFrame>;

/** In the March for an AI Treaty's site, its red in place of the orange. */
const inTreaty = (children: ReactNode) => <div className={treaty.colours}>{inFrame(children)}</div>;

export const marchSignup: Group = {
  id: "march-signup",
  title: "The marches' pages",
  examples: [
    {
      name: "MarchSignupFrame",
      file: "app/(sites)/_components/MarchSignupFrame.tsx",
      variants: [
        {
          label: "The sub-site's frame: its background and type",
          render: () => inFrame(<p>An example paragraph.</p>),
        },
      ],
    },
    {
      name: "SignupHero",
      file: "app/(sites)/_components/SignupHero.tsx",
      variants: [
        {
          label: "The sign-up page's first screen, with how many have registered",
          render: () =>
            inFrame(
              <MarchSignups signups={1234}>
                <SignupHero march={march} {...HERO} />
              </MarchSignups>,
            ),
        },
        { label: "When Luma can't say how many", render: () => inFrame(<SignupHero march={march} {...HERO} />) },
      ],
    },
    {
      name: "TreatyHero",
      file: "app/(sites)/ai-treaty-now/_components/TreatyHero.tsx",
      variants: [
        {
          label: "The March for an AI Treaty's first screen, in its red and blue, with its photos",
          render: () => inTreaty(<TreatyHero />),
        },
      ],
    },
    {
      name: "HeroPhotos",
      file: "app/(sites)/ai-treaty-now/_components/HeroPhotos.tsx",
      variants: [
        {
          label: "The March for an AI Treaty's hero's photos in quarters, the line down the middle slanting",
          render: () =>
            inTreaty(
              <section className={m("hero")}>
                <HeroPhotos photos={treatyHeroPhotos} />
              </section>,
            ),
        },
      ],
    },
    {
      name: "TreatyHeader",
      file: "app/(sites)/ai-treaty-now/_components/TreatyHeader.tsx",
      variants: [
        {
          label: "The March for an AI Treaty's bar across the top, with its wide logo",
          render: () => inTreaty(<TreatyHeader />),
        },
      ],
    },
    {
      name: "TreatyProse",
      file: "app/(sites)/ai-treaty-now/_components/TreatyProse.tsx",
      variants: [
        {
          label: "AI Treaty Now's contact preferences, asking for a link, in its own look",
          render: () =>
            inTreaty(
              <TreatyProse>
                <SettingsStartExample organisation={TREATY_ORGANISATION} />
              </TreatyProse>,
            ),
        },
        {
          label: "AI Treaty Now's contact preferences: its Updates, and Luma's messages from its calendar",
          render: () =>
            inTreaty(
              <TreatyProse>
                <EmailSettingsExample view={exampleSettings} organisation={TREATY_ORGANISATION} />
              </TreatyProse>,
            ),
        },
      ],
    },
    {
      name: "TreatyMarching",
      file: "app/(sites)/ai-treaty-now/_components/TreatyMarching.tsx",
      variants: [
        {
          label: "The groups marching, each by its logo on a black band, AI Treaty Now's in the middle",
          render: () => inTreaty(<TreatyMarching />),
        },
      ],
    },
    {
      name: "PastHero",
      file: "app/(sites)/pauseai-uk/(march)/_components/PastHero.tsx",
      variants: [
        {
          label: "A past march's first screen: what we said of the day, its film, and how many registered",
          render: () => inFrame(<PastHero march={novemberMarch} registered={1234} />),
        },
      ],
    },
    {
      name: "HeroFilm",
      file: "app/(sites)/pauseai-uk/(march)/_components/HeroFilm.tsx",
      variants: [
        {
          label: "A past march's film in its white frame, askew until it plays",
          render: () =>
            inFrame(
              <div style={{ maxWidth: 560, padding: 40, background: "var(--text)" }}>
                <HeroFilm film={novemberMarch.record.film} />
              </div>,
            ),
        },
      ],
    },
    {
      name: "HeroFacts",
      file: "app/(sites)/_components/HeroFacts.tsx",
      variants: [
        {
          label: "A march's when and where, with its route",
          render: () =>
            inFrame(
              <div style={{ padding: 24, background: "var(--text)", color: "var(--white)" }}>
                <HeroFacts march={novemberMarch} />
              </div>,
            ),
        },
      ],
    },
    {
      name: "HeroFact",
      file: "app/(sites)/_components/HeroFacts.tsx",
      variants: [
        {
          label: "One fact beside its icon",
          render: () =>
            inFrame(
              <div style={{ padding: 24, background: "var(--text)", color: "var(--white)" }}>
                <HeroFact icon="map-pin">
                  <p>London</p>
                </HeroFact>
              </div>,
            ),
        },
      ],
    },
    {
      name: "HeroPhoto",
      file: "app/(sites)/_components/HeroPhoto.tsx",
      variants: [
        {
          label: "A hero's photo, placed by where its subject is",
          render: () =>
            inFrame(
              <div style={{ position: "relative", height: 320, overflow: "hidden", background: "var(--text)" }}>
                <HeroPhoto
                  src="/pauseai-uk/images/march-signup/hero-march.jpg"
                  width={1524}
                  height={716}
                  focus={56}
                  phone="60% 100%"
                />
              </div>,
            ),
        },
      ],
    },
    {
      name: "SignupRegistered",
      file: "app/(sites)/pauseai-uk/(march)/_components/SignupRegistered.tsx",
      variants: [
        {
          label: "How many registered for a past march, as under its hero's button",
          render: () =>
            inFrame(
              <div style={{ padding: 24, background: "var(--text)", color: "var(--white)" }}>
                <SignupRegistered count={1234} />
              </div>,
            ),
        },
      ],
    },
    {
      name: "SignupGoing",
      file: "app/(sites)/_components/SignupGoing.tsx",
      variants: [
        {
          label: "How many have registered, as under the hero's buttons",
          render: () =>
            inFrame(
              <div style={{ padding: 24, background: "var(--text)", color: "var(--white)" }}>
                <MarchSignups signups={1234}>
                  <SignupGoing />
                </MarchSignups>
              </div>,
            ),
        },
      ],
    },
    {
      name: "Marker",
      file: "app/(sites)/_components/Marker.tsx",
      variants: [
        {
          label: "Words underlined in marker pen",
          render: () =>
            inFrame(
              <p style={{ padding: 24 }}>
                An example sentence, <Marker type="underline">with its key words marked</Marker>.
              </p>,
            ),
        },
        {
          label: "A figure circled",
          render: () =>
            inFrame(
              <p style={{ padding: 32, fontSize: 44 }}>
                <Marker type="circle">1,000</Marker>
              </p>,
            ),
        },
      ],
    },
    {
      name: "SignupCase",
      file: "app/(sites)/_components/SignupCase.tsx",
      variants: [
        { label: "Why we're marching", render: () => inFrame(<SignupCase {...CASE} />) },
        { label: "On a past march's page", render: () => inFrame(<SignupCase past {...CASE} />) },
      ],
    },
    {
      name: "SignupDemand",
      file: "app/(sites)/_components/SignupDemand.tsx",
      variants: [
        { label: "What we want", render: () => inFrame(<SignupDemand {...DEMAND} />) },
        {
          label: "The March for an AI Treaty's law and call, on its blue",
          render: () =>
            inTreaty(
              <div className={treaty["blue-band"]}>
                <SignupDemand law={treatyLaw} call={null} proposal={false} />
              </div>,
            ),
        },
      ],
    },
    {
      name: "SignupTurnout",
      file: "app/(sites)/pauseai-uk/(march)/_components/SignupTurnout.tsx",
      variants: [
        { label: "The turnouts, the goal circled", render: () => inFrame(<SignupTurnout />) },
        { label: "On a past march's page, ending at its own turnout", render: () => inFrame(<SignupTurnout past />) },
      ],
    },
    {
      name: "SignupPhotos",
      file: "app/(sites)/_components/SignupPhotos.tsx",
      variants: [
        { label: "The photo staircase, and the press", render: () => inFrame(<SignupPhotos {...PHOTOS} />) },
        {
          label: "The March for an AI Treaty's, in its red",
          render: () => inTreaty(<SignupPhotos photos={treatyStaircasePhotos} press={treatyPress} />),
        },
      ],
    },
    {
      name: "SignupDay",
      file: "app/(sites)/_components/SignupDay.tsx",
      variants: [
        {
          label: "On the day, before the route is settled",
          render: () => inFrame(<SignupDay march={march} {...DAY} />),
        },
        { label: "With the route", render: () => inFrame(<SignupDay march={novemberMarch} {...DAY} />) },
      ],
    },
    {
      name: "SignupRegister",
      file: "app/(sites)/_components/SignupRegister.tsx",
      variants: [{ label: "The register band, with the form", render: () => <SignupRegisterExample /> }],
    },
    {
      name: "SignupForm",
      file: "app/(sites)/_components/SignupForm.tsx",
      variants: [{ label: "The form, whose action logs what it's sent", render: () => <SignupFormExample /> }],
    },
    {
      name: "SignupCount",
      file: "app/(sites)/_components/SignupCount.tsx",
      variants: [
        {
          label: "How many have registered, as in the form's corner",
          render: () => inFrame(<SignupCount count={1234} />),
        },
      ],
    },
    {
      name: "MarchSignups",
      file: "app/(sites)/_components/MarchSignups.tsx",
      variants: [
        {
          label: "The count for the hero and the form, the register band in it",
          render: () => <SignupRegisterExample />,
        },
      ],
    },
    {
      name: "SignupFlow",
      file: "app/(sites)/pauseai-uk/(march)/_components/SignupFlow.tsx",
      variants: [
        { label: "The cards, starting with the form, in the register band", render: () => <SignupRegisterExample /> },
      ],
    },
    {
      name: "ShareCard",
      file: "app/(sites)/pauseai-uk/(march)/_components/ShareCard.tsx",
      variants: [{ label: "The share card, after registering", render: () => <ShareCardExample /> }],
    },
    {
      name: "MarchOver",
      file: "app/(sites)/pauseai-uk/(march)/_components/MarchOver.tsx",
      variants: [{ label: "A past march's last band, where the form was", render: () => inFrame(<MarchOver />) }],
    },
    {
      name: "TreatyRegisterForm",
      file: "app/(sites)/ai-treaty-now/_components/TreatyRegisterForm.tsx",
      variants: [
        {
          label:
            "The March for an AI Treaty's form, with a ZIP code and a tick for texts, whose action logs what it's sent",
          render: () => <TreatyRegisterFormExample />,
        },
      ],
    },
    {
      name: "SignupCards",
      file: "app/(sites)/_components/SignupCards.tsx",
      variants: [
        {
          label: "A march's form, then what comes after it, swapped in its place once someone registers",
          render: () => <TreatyRegisterFormExample />,
        },
      ],
    },
    {
      name: "SignupDone",
      file: "app/(sites)/_components/SignupDone.tsx",
      variants: [
        {
          label: "That someone is registered, alone in a card, as after the March for an AI Treaty's form",
          render: () =>
            inTreaty(
              <div style={{ maxWidth: 560, padding: 24 }}>
                <div className={m("share-panel")}>
                  <SignupDone title="You’re registered">We’ll write to testy@example.org.</SignupDone>
                </div>
              </div>,
            ),
        },
        {
          label: "Large, where it's all its card says",
          render: () =>
            inTreaty(
              <div style={{ maxWidth: 560, padding: 24 }}>
                <div className={m("share-panel")}>
                  <SignupDone title="You’re registered" large>
                    We’ll write to testy@example.org.
                  </SignupDone>
                </div>
              </div>,
            ),
        },
      ],
    },
  ],
};
