// The marches' pages, the next march's sign-up and a past march's record
// (app/(march)/_components/), each in the sub-site's frame,
// which gives it its type and colours.
import type { ReactNode } from "react";
import { m } from "@/app/(march)/_components/classes";
import HeroFacts, { HeroFact } from "@/app/(march)/_components/HeroFacts";
import HeroFilm from "@/app/(march)/_components/HeroFilm";
import HeroPhoto from "@/app/(march)/_components/HeroPhoto";
import MarchOver from "@/app/(march)/_components/MarchOver";
import MarchSignupFrame from "@/app/(march)/_components/MarchSignupFrame";
import MarchSignups from "@/app/(march)/_components/MarchSignups";
import Marker from "@/app/(march)/_components/Marker";
import PastHero from "@/app/(march)/_components/PastHero";
import SignupCount from "@/app/(march)/_components/SignupCount";
import SignupCase from "@/app/(march)/_components/SignupCase";
import SignupDay from "@/app/(march)/_components/SignupDay";
import SignupDemand from "@/app/(march)/_components/SignupDemand";
import SignupGoing from "@/app/(march)/_components/SignupGoing";
import SignupHero from "@/app/(march)/_components/SignupHero";
import SignupPhotos from "@/app/(march)/_components/SignupPhotos";
import SignupRegistered from "@/app/(march)/_components/SignupRegistered";
import SignupTurnout from "@/app/(march)/_components/SignupTurnout";
import { march, novemberMarch, novemberMarchFilm } from "@/lib/content/march";
import { treatyHeroPhotos, treatyLaw, treatyPress, treatyStaircasePhotos } from "@/lib/content/treaty-march";
import HeroPhotos from "@/app/(march)/(treaty)/_components/HeroPhotos";
import TreatyHeader from "@/app/(march)/(treaty)/_components/TreatyHeader";
import TreatyHero from "@/app/(march)/(treaty)/_components/TreatyHero";
import TreatyMarching from "@/app/(march)/(treaty)/_components/TreatyMarching";
import TreatyRegisterForm from "@/app/(march)/(treaty)/_components/TreatyRegisterForm";
import treaty from "@/app/(march)/(treaty)/treaty.module.css";
import type { Group } from "../_components/types";
import { ShareCardExample, SignupFormExample, SignupRegisterExample } from "./march-signup.client";

const inFrame = (children: ReactNode) => <MarchSignupFrame>{children}</MarchSignupFrame>;

/** In the March for an AI Treaty's site, its red in place of the orange. */
const inTreaty = (children: ReactNode) => <div className={treaty.colours}>{inFrame(children)}</div>;

export const marchSignup: Group = {
  id: "march-signup",
  title: "The marches' pages",
  examples: [
    {
      name: "MarchSignupFrame",
      file: "app/(march)/_components/MarchSignupFrame.tsx",
      variants: [
        {
          label: "The sub-site's frame: its background and type",
          render: () => inFrame(<p>An example paragraph.</p>),
        },
      ],
    },
    {
      name: "SignupHero",
      file: "app/(march)/_components/SignupHero.tsx",
      variants: [
        {
          label: "The sign-up page's first screen, with how many have registered",
          render: () =>
            inFrame(
              <MarchSignups signups={1234}>
                <SignupHero march={march} />
              </MarchSignups>,
            ),
        },
        { label: "When Luma can't say how many", render: () => inFrame(<SignupHero march={march} />) },
      ],
    },
    {
      name: "TreatyHero",
      file: "app/(march)/(treaty)/_components/TreatyHero.tsx",
      variants: [
        {
          label: "The March for an AI Treaty's first screen, in its red and blue, with its photos",
          render: () => inTreaty(<TreatyHero />),
        },
      ],
    },
    {
      name: "HeroPhotos",
      file: "app/(march)/(treaty)/_components/HeroPhotos.tsx",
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
      file: "app/(march)/(treaty)/_components/TreatyHeader.tsx",
      variants: [
        {
          label: "The March for an AI Treaty's bar across the top, with its wide logo",
          render: () => inTreaty(<TreatyHeader />),
        },
      ],
    },
    {
      name: "TreatyMarching",
      file: "app/(march)/(treaty)/_components/TreatyMarching.tsx",
      variants: [
        {
          label: "The groups marching, each by its logo on a black band, AI Treaty Now's in the middle",
          render: () => inTreaty(<TreatyMarching />),
        },
      ],
    },
    {
      name: "PastHero",
      file: "app/(march)/_components/PastHero.tsx",
      variants: [
        {
          label: "A past march's first screen: what we said of the day, its film, and how many registered",
          render: () => inFrame(<PastHero march={novemberMarch} registered={1234} />),
        },
      ],
    },
    {
      name: "HeroFilm",
      file: "app/(march)/_components/HeroFilm.tsx",
      variants: [
        {
          label: "A past march's film in its white frame, askew until it plays",
          render: () =>
            inFrame(
              <div style={{ maxWidth: 560, padding: 40, background: "var(--text)" }}>
                <HeroFilm film={novemberMarchFilm} />
              </div>,
            ),
        },
      ],
    },
    {
      name: "HeroFacts",
      file: "app/(march)/_components/HeroFacts.tsx",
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
      file: "app/(march)/_components/HeroFacts.tsx",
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
      file: "app/(march)/_components/HeroPhoto.tsx",
      variants: [
        {
          label: "A hero's photo, placed by where its subject is",
          render: () =>
            inFrame(
              <div style={{ position: "relative", height: 320, overflow: "hidden", background: "var(--text)" }}>
                <HeroPhoto
                  src="/images/march-signup/hero-march.jpg"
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
      file: "app/(march)/_components/SignupRegistered.tsx",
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
      file: "app/(march)/_components/SignupGoing.tsx",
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
      file: "app/(march)/_components/Marker.tsx",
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
      file: "app/(march)/_components/SignupCase.tsx",
      variants: [
        { label: "Why we're marching", render: () => inFrame(<SignupCase />) },
        { label: "On a past march's page", render: () => inFrame(<SignupCase past />) },
      ],
    },
    {
      name: "SignupDemand",
      file: "app/(march)/_components/SignupDemand.tsx",
      variants: [
        { label: "What we want", render: () => inFrame(<SignupDemand />) },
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
      file: "app/(march)/_components/SignupTurnout.tsx",
      variants: [
        { label: "The turnouts, the goal circled", render: () => inFrame(<SignupTurnout />) },
        { label: "On a past march's page, ending at its own turnout", render: () => inFrame(<SignupTurnout past />) },
      ],
    },
    {
      name: "SignupPhotos",
      file: "app/(march)/_components/SignupPhotos.tsx",
      variants: [
        { label: "The photo staircase, and the press", render: () => inFrame(<SignupPhotos />) },
        {
          label: "The March for an AI Treaty's, in its red",
          render: () => inTreaty(<SignupPhotos photos={treatyStaircasePhotos} press={treatyPress} />),
        },
      ],
    },
    {
      name: "SignupDay",
      file: "app/(march)/_components/SignupDay.tsx",
      variants: [
        { label: "On the day, before the route is settled", render: () => inFrame(<SignupDay march={march} />) },
        { label: "With the route", render: () => inFrame(<SignupDay march={novemberMarch} />) },
      ],
    },
    {
      name: "SignupRegister",
      file: "app/(march)/_components/SignupRegister.tsx",
      variants: [{ label: "The register band, with the form", render: () => <SignupRegisterExample /> }],
    },
    {
      name: "SignupForm",
      file: "app/(march)/_components/SignupForm.tsx",
      variants: [{ label: "The form, whose action logs what it's sent", render: () => <SignupFormExample /> }],
    },
    {
      name: "SignupCount",
      file: "app/(march)/_components/SignupCount.tsx",
      variants: [
        {
          label: "How many have registered, as in the form's corner",
          render: () => inFrame(<SignupCount count={1234} />),
        },
      ],
    },
    {
      name: "MarchSignups",
      file: "app/(march)/_components/MarchSignups.tsx",
      variants: [
        {
          label: "The count for the hero and the form, the register band in it",
          render: () => <SignupRegisterExample />,
        },
      ],
    },
    {
      name: "SignupFlow",
      file: "app/(march)/_components/SignupFlow.tsx",
      variants: [
        { label: "The cards, starting with the form, in the register band", render: () => <SignupRegisterExample /> },
      ],
    },
    {
      name: "ShareCard",
      file: "app/(march)/_components/ShareCard.tsx",
      variants: [{ label: "The share card, after registering", render: () => <ShareCardExample /> }],
    },
    {
      name: "MarchOver",
      file: "app/(march)/_components/MarchOver.tsx",
      variants: [{ label: "A past march's last band, where the form was", render: () => inFrame(<MarchOver />) }],
    },
    {
      name: "TreatyRegisterForm",
      file: "app/(march)/(treaty)/_components/TreatyRegisterForm.tsx",
      variants: [
        {
          label: "The March for an AI Treaty's form, which says registering isn't open yet",
          render: () =>
            inTreaty(
              <div style={{ maxWidth: 560, padding: 24 }}>
                <TreatyRegisterForm />
              </div>,
            ),
        },
      ],
    },
  ],
};
