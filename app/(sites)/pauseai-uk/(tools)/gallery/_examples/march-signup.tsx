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
import { freezeHeroPhotos, freezePress, freezeStaircasePhotos, freezeMarch } from "@/lib/content/safeai-us/march";
import HeroPhotos from "@/app/(sites)/safeai-us/_components/HeroPhotos";
import FreezeFooter from "@/app/(sites)/safeai-us/_components/FreezeFooter";
import FreezeHeader from "@/app/(sites)/safeai-us/_components/FreezeHeader";
import FreezeChoice from "@/app/(sites)/safeai-us/_components/FreezeChoice";
import FreezeFilm from "@/app/(sites)/safeai-us/_components/FreezeFilm";
import FreezeHero from "@/app/(sites)/safeai-us/_components/FreezeHero";
import FreezeMarching from "@/app/(sites)/safeai-us/_components/FreezeMarching";
import FreezeProse from "@/app/(sites)/safeai-us/_components/FreezeProse";
import { exampleSettings } from "@/app/(sites)/_components/contact-preferences/EmailSettings.examples";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { EmailSettingsExample, SettingsStartExample } from "./email-settings.client";
import FreezeMarchPage from "@/app/(sites)/safeai-us/_components/FreezeMarchPage";
import freeze from "@/app/(sites)/safeai-us/freeze.module.css";
import type { Group } from "../_components/types";
import SignupDone from "@/app/(sites)/_components/SignupDone";
import {
  ShareCardExample,
  SignupFormExample,
  SignupRegisterExample,
  FreezeCityFieldExample,
  FreezeComboExample,
  FreezeCountryFieldExample,
  FreezeRegisterFormExample,
  FreezeSignupFormExample,
  FreezeWhereExample,
} from "./march-signup.client";

const inFrame = (children: ReactNode) => <MarchSignupFrame>{children}</MarchSignupFrame>;

/** In the March to Freeze AI's site, its red in place of the orange. */
const inAlliance = (children: ReactNode) => <div className={freeze.colours}>{inFrame(children)}</div>;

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
      name: "FreezeHero",
      file: "app/(sites)/safeai-us/_components/FreezeHero.tsx",
      variants: [
        {
          label:
            "The March to Freeze AI's first screen, in its red and blue, with its photos, and the choice of where to march in place of a hero's buttons",
          render: () =>
            inAlliance(
              <FreezeChoice>
                <FreezeHero march={freezeMarch} />
              </FreezeChoice>,
            ),
        },
      ],
    },
    {
      name: "HeroPhotos",
      file: "app/(sites)/safeai-us/_components/HeroPhotos.tsx",
      variants: [
        {
          label: "The March to Freeze AI's hero's photos in quarters, the line down the middle slanting",
          render: () =>
            inAlliance(
              <section className={m("hero")}>
                <HeroPhotos photos={freezeHeroPhotos} />
              </section>,
            ),
        },
      ],
    },
    {
      name: "FreezeHeader",
      file: "app/(sites)/safeai-us/_components/FreezeHeader.tsx",
      variants: [
        {
          label: "The March to Freeze AI's bar across the top, with its wide logo",
          render: () => inAlliance(<FreezeHeader />),
        },
      ],
    },
    {
      name: "FreezeFooter",
      file: "app/(sites)/safeai-us/_components/FreezeFooter.tsx",
      variants: [
        {
          label: "The foot of the March to Freeze AI's pages: its accounts and email addresses",
          render: () => inAlliance(<FreezeFooter />),
        },
      ],
    },
    {
      name: "FreezeProse",
      file: "app/(sites)/safeai-us/_components/FreezeProse.tsx",
      variants: [
        {
          label: "March to Freeze AI's contact preferences, asking for a link, in its own look",
          render: () =>
            inAlliance(
              <FreezeProse>
                <SettingsStartExample organisation={ALLIANCE_ORGANISATION} />
              </FreezeProse>,
            ),
        },
        {
          label: "March to Freeze AI's contact preferences: its Updates, and Luma's messages from its calendar",
          render: () =>
            inAlliance(
              <FreezeProse>
                <EmailSettingsExample view={exampleSettings} organisation={ALLIANCE_ORGANISATION} />
              </FreezeProse>,
            ),
        },
      ],
    },
    {
      name: "FreezeFilm",
      file: "app/(sites)/safeai-us/_components/FreezeFilm.tsx",
      variants: [
        {
          label: "The march's film, which plays by itself, without sound, while it's on screen",
          render: () => inAlliance(<FreezeFilm />),
        },
      ],
    },
    {
      name: "FreezeMarching",
      file: "app/(sites)/safeai-us/_components/FreezeMarching.tsx",
      variants: [
        {
          label: "The groups marching, each by its logo on a black band, under the march's film",
          render: () => inAlliance(<FreezeMarching />),
        },
      ],
    },
    {
      name: "PastHero",
      file: "app/(sites)/pauseai-uk/(march)/_components/PastHero.tsx",
      variants: [
        {
          label: "A past march's first screen: what we said of the day, its film, and how many registered",
          render: () => inFrame(<PastHero march={novemberMarch} nextMarch={march} registered={1234} />),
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
          label: "The March to Freeze AI's, the treaty alone, on its blue",
          render: () =>
            inAlliance(
              <div className={freeze["blue-band"]}>
                <SignupDemand law={null} call={null} proposal={false} />
              </div>,
            ),
        },
      ],
    },
    {
      name: "SignupTurnout",
      file: "app/(sites)/pauseai-uk/(march)/_components/SignupTurnout.tsx",
      variants: [
        {
          label: "The turnouts, the goal circled",
          render: () => inFrame(<SignupTurnout goal={{ date: march.dateWritten, figure: march.signup.goal }} />),
        },
        {
          label: "On a past march's page, ending at its own turnout",
          render: () => inFrame(<SignupTurnout goal={null} />),
        },
      ],
    },
    {
      name: "SignupPhotos",
      file: "app/(sites)/_components/SignupPhotos.tsx",
      variants: [
        { label: "The photo staircase, and the press", render: () => inFrame(<SignupPhotos {...PHOTOS} />) },
        {
          label: "The March to Freeze AI's, in its red",
          render: () => inAlliance(<SignupPhotos photos={freezeStaircasePhotos} press={freezePress} />),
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
      name: "FreezeRegisterForm",
      file: "app/(sites)/safeai-us/_components/FreezeRegisterForm.tsx",
      variants: [
        {
          label:
            "The March to Freeze AI's form, starting on San Francisco, with what comes after it, whose action logs what it's sent",
          render: () => <FreezeRegisterFormExample />,
        },
      ],
    },
    {
      name: "FreezeSignupForm",
      file: "app/(sites)/safeai-us/_components/FreezeSignupForm.tsx",
      variants: [
        {
          label:
            "The March to Freeze AI's own form: where they'll march as lozenges, then what that sign-up asks, whose action logs and fails",
          render: () => <FreezeSignupFormExample />,
        },
      ],
    },
    {
      name: "FreezeWhere",
      file: "app/(sites)/safeai-us/_components/FreezeWhere.tsx",
      variants: [
        {
          label: "The hero's choice of where to march, a march's lozenges filled, over the form it leads to",
          render: () => <FreezeWhereExample />,
        },
      ],
    },
    {
      name: "FreezeMarchPage",
      file: "app/(sites)/safeai-us/_components/FreezeMarchPage.tsx",
      variants: [
        {
          label:
            "A link from a lozenge to its march's own page on another site, after its name, on a lozenge filled and not",
          render: () => (
            <div className={freeze.colours} style={{ display: "flex", gap: 8 }}>
              <div className={`${freeze.lozenge} ${freeze["lozenge-filled"]}`}>
                London <FreezeMarchPage page="https://pauseai.uk/march" name="London" />
              </div>
              <div className={freeze.lozenge}>
                London <FreezeMarchPage page="https://pauseai.uk/march" name="London" />
              </div>
            </div>
          ),
        },
      ],
    },
    {
      name: "FreezeChoice",
      file: "app/(sites)/safeai-us/_components/FreezeChoice.tsx",
      variants: [
        {
          label: "The one choice of where to march, for the hero's lozenges and the form's",
          render: () => <FreezeWhereExample />,
        },
      ],
    },
    {
      name: "FreezeCountryField",
      file: "app/(sites)/safeai-us/_components/FreezeCountryField.tsx",
      variants: [
        {
          label: "The form's country field, typed to search or picked from its list",
          render: () => <FreezeCountryFieldExample />,
        },
      ],
    },
    {
      name: "FreezeCityField",
      file: "app/(sites)/safeai-us/_components/FreezeCityField.tsx",
      variants: [
        {
          label: "The form's city field, in Germany: type “ber” for its list, or “zz” for a city it hasn't",
          render: () => <FreezeCityFieldExample picked={false} />,
        },
        {
          label: "With a city picked, whose name in English differs, and the button to pick another",
          render: () => <FreezeCityFieldExample picked />,
        },
        {
          label: "Sent with no city picked, which it says over its box",
          render: () => <FreezeCityFieldExample picked={false} problem="Please pick your city from the list." />,
        },
      ],
    },
    {
      name: "FreezeCombo",
      file: "app/(sites)/safeai-us/_components/FreezeCombo.tsx",
      variants: [
        {
          label: "The box and list the country and city fields share, with its mark, listing its choices when clicked",
          render: () => <FreezeComboExample />,
        },
      ],
    },
    {
      name: "SignupCards",
      file: "app/(sites)/_components/SignupCards.tsx",
      variants: [
        {
          label: "A march's form, then what comes after it, swapped in its place once someone registers",
          render: () => <FreezeRegisterFormExample />,
        },
      ],
    },
    {
      name: "SignupDone",
      file: "app/(sites)/_components/SignupDone.tsx",
      variants: [
        {
          label: "That someone is registered, alone in a card, as after the March to Freeze AI's form",
          render: () =>
            inAlliance(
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
            inAlliance(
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
