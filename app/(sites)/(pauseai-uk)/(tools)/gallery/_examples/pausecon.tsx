// PauseCon UK 2027's page, its sign-up form and its nights form
// (app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/), each in the march
// sub-site's frame, which gives it its type and colours.
import type { ReactNode } from "react";
import MarchSignupFrame from "@/app/(sites)/_components/MarchSignupFrame";
import DateBlock from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/DateBlock";
import DonateRow from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/DonateRow";
import { pauseConNightsCopy } from "@/lib/content/pauseai-uk/pausecon-nights";
import PauseConAbout, {
  PauseConExpect,
} from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConAbout";
import PauseConBar from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConBar";
import PauseConHero from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConHero";
import PauseConLogistics, {
  PauseConHowTo,
} from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConLogistics";
import PauseConPhotos from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConPhotos";
import PauseConProgramme from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConProgramme";
import PauseConSpeakers, {
  PauseConQuestions,
} from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConSpeakers";
import SignUpAlready from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpAlready";
import SignUpButton from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpButton";
import SignUpDone from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpDone";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-uk-2027";
import type { Group } from "../_components/types";
import { EXAMPLE_NIGHTS } from "./pausecon.examples";
import { NightsFormExample, PauseConNightsExample, PauseConSignUpExample, SignUpFormExample } from "./pausecon.client";

/** A sign-up with a day of each kind, a bed asked for, and the march, as the route answers it. */
const SIGNED_UP_EXAMPLE: Extract<PauseConSignupResult, { ok: true }> = {
  ok: true,
  days: [
    { day: "saturday", status: "registered", url: "https://luma.com/example-saturday" },
    { day: "panel", status: "pending", url: "https://luma.com/example-panel" },
    { day: "monday", status: "retrying", url: "https://luma.com/example-monday" },
    { day: "lobby", status: "not-registered", url: "https://luma.com/example-lobby" },
  ],
  bed: true,
  waiting: true,
  march: true,
};

const inFrame = (children: ReactNode) => <MarchSignupFrame>{children}</MarchSignupFrame>;

/** A card on its own, at the width it has on the form's page, on that page's cream. */
const card = (children: ReactNode) =>
  inFrame(<div style={{ maxWidth: 780, padding: 24, background: "var(--surface-2)" }}>{children}</div>);

export const pausecon: Group = {
  id: "pausecon",
  title: "PauseCon's page and sign-up",
  examples: [
    {
      name: "PauseConHero",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConHero.tsx",
      variants: [{ label: "The opening, with the four days under it", render: () => inFrame(<PauseConHero />) }],
    },
    {
      name: "SignUpButton",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpButton.tsx",
      variants: [
        {
          label: "The button to the form",
          render: () =>
            inFrame(
              <div style={{ padding: 24 }}>
                <SignUpButton />
              </div>,
            ),
        },
      ],
    },
    {
      name: "PauseConBar",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConBar.tsx",
      variants: [
        {
          label: "The bar that follows the page down, shown, held in a box of its own",
          // A transform makes the box what the bar is fixed to, so it stays in its example.
          render: () =>
            inFrame(
              <div style={{ position: "relative", height: 160, overflow: "hidden", transform: "translateZ(0)" }}>
                <PauseConBar shown />
              </div>,
            ),
        },
      ],
    },
    {
      name: "PauseConAbout",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConAbout.tsx",
      variants: [{ label: "What it is, and who it's for", render: () => inFrame(<PauseConAbout />) }],
    },
    {
      name: "PauseConExpect",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConAbout.tsx",
      variants: [
        { label: "What to expect, three across, a photo over each", render: () => inFrame(<PauseConExpect />) },
      ],
    },
    {
      name: "PauseConPhotos",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConPhotos.tsx",
      variants: [{ label: "A strip of photos of people at past PauseCons", render: () => inFrame(<PauseConPhotos />) }],
    },
    {
      name: "PauseConLogistics",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConLogistics.tsx",
      variants: [{ label: "The logistics, a row each", render: () => inFrame(<PauseConLogistics />) }],
    },
    {
      name: "PauseConHowTo",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConLogistics.tsx",
      variants: [{ label: "How to sign up, on the darker cream", render: () => inFrame(<PauseConHowTo />) }],
    },
    {
      name: "PauseConProgramme",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConProgramme.tsx",
      variants: [{ label: "The programme, a row a day", render: () => inFrame(<PauseConProgramme />) }],
    },
    {
      name: "PauseConSpeakers",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConSpeakers.tsx",
      variants: [
        {
          label: "Past speakers, each with their photo and what they are",
          render: () => inFrame(<PauseConSpeakers />),
        },
      ],
    },
    {
      name: "PauseConQuestions",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConSpeakers.tsx",
      variants: [{ label: "Where to send questions", render: () => inFrame(<PauseConQuestions />) }],
    },
    {
      name: "PauseConSignUp",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConSignUp.tsx",
      variants: [
        {
          label: "The form's page, whose form says someone has signed up already",
          render: () => <PauseConSignUpExample answer={{ ok: false, reason: "already" }} />,
        },
        {
          label: "Before the conference is set up",
          render: () => <PauseConSignUpExample open={false} answer={{ ok: false, reason: "not-open" }} />,
        },
      ],
    },
    {
      name: "SignUpForm",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpForm.tsx",
      variants: [
        { label: "The form, whose sending logs what it's sent", render: () => <SignUpFormExample /> },
        {
          label: "Once accommodation has closed: No chosen, and too late to book",
          render: () => <SignUpFormExample bedsOpen={false} />,
        },
      ],
    },
    {
      name: "PauseConNights",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConNights.tsx",
      variants: [
        {
          label: "The nights page for someone whose bed is approved, whose form says they've sent it already",
          render: () => (
            <PauseConNightsExample opened={{ offered: EXAMPLE_NIGHTS }} answer={{ ok: false, reason: "sent" }} />
          ),
        },
        {
          label: "A link whose nights were sent already",
          render: () => <PauseConNightsExample opened="sent" answer={{ ok: false, reason: "sent" }} />,
        },
        {
          label: "A link that's no one's",
          render: () => <PauseConNightsExample opened="broken" answer={{ ok: false, reason: "gone" }} />,
        },
      ],
    },
    {
      name: "NightsForm",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/NightsForm.tsx",
      variants: [{ label: "The nights form, whose sending logs what it's sent", render: () => <NightsFormExample /> }],
    },
    {
      name: "DateBlock",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/DateBlock.tsx",
      variants: [
        {
          label: "A date, as the form's timetable has it",
          render: () => card(<DateBlock when="Saturday 27 February" />),
        },
      ],
    },
    {
      name: "DonateRow",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/DonateRow.tsx",
      variants: [
        {
          label: "The nights page's, whose button opens Stripe's page in a new window",
          render: () =>
            card(<DonateRow body={pauseConNightsCopy.donate.body} button={pauseConNightsCopy.donate.button} />),
        },
      ],
    },
    {
      name: "SignUpDone",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpDone.tsx",
      variants: [
        {
          label:
            "A day registered, one waiting for approval, one the site will register soon, one Luma declined, the march, and a bed asked for",
          render: () => card(<SignUpDone result={SIGNED_UP_EXAMPLE} />),
        },
        {
          label: "The lobby, for someone who lives in the UK, asked to write to their MP",
          render: () =>
            card(
              <SignUpDone
                result={{ ok: true, days: SIGNED_UP_EXAMPLE.days.slice(3), bed: false, waiting: false, march: false }}
                write="/campaigns/meet-your-mp#name=Jane+Smith&postcode=SW1A+1AA&address=1+Example+Street"
              />,
            ),
        },
        {
          label: "One day, and nothing for staff to decide",
          render: () =>
            card(
              <SignUpDone
                result={{
                  ok: true,
                  days: SIGNED_UP_EXAMPLE.days.slice(0, 1),
                  bed: false,
                  waiting: false,
                  march: false,
                }}
              />,
            ),
        },
      ],
    },
    {
      name: "SignUpAlready",
      file: "app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpAlready.tsx",
      variants: [{ label: "To someone whose email has signed up already", render: () => card(<SignUpAlready />) }],
    },
  ],
};
