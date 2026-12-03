// PauseCon London 2027's page and its sign-up form
// (app/(march)/pausecon-london-2027/_components/), each in the march
// sub-site's frame, which gives it its type and colours.
import type { ReactNode } from "react";
import MarchSignupFrame from "@/app/(march)/_components/MarchSignupFrame";
import PauseConAbout, { PauseConExpect } from "@/app/(march)/pausecon-london-2027/_components/PauseConAbout";
import PauseConHero from "@/app/(march)/pausecon-london-2027/_components/PauseConHero";
import PauseConLogistics, { PauseConHowTo } from "@/app/(march)/pausecon-london-2027/_components/PauseConLogistics";
import PauseConProgramme from "@/app/(march)/pausecon-london-2027/_components/PauseConProgramme";
import PauseConSpeakers, { PauseConQuestions } from "@/app/(march)/pausecon-london-2027/_components/PauseConSpeakers";
import SignUpAlready from "@/app/(march)/pausecon-london-2027/_components/SignUpAlready";
import SignUpButton from "@/app/(march)/pausecon-london-2027/_components/SignUpButton";
import SignUpDone from "@/app/(march)/pausecon-london-2027/_components/SignUpDone";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-london-2027";
import type { Group } from "../_components/types";
import { PauseConSignUpExample, SignUpFormExample } from "./pausecon.client";

/** A sign-up with a day of each kind, a bed asked for, as the route answers it. */
const SIGNED_UP_EXAMPLE: Extract<PauseConSignupResult, { ok: true }> = {
  ok: true,
  days: [
    { day: "saturday", status: "registered", url: "https://luma.com/example-saturday" },
    { day: "panel", status: "pending", url: "https://luma.com/example-panel" },
    { day: "lobby", status: "not-registered", url: "https://luma.com/example-lobby" },
  ],
  bed: true,
  waiting: true,
};

const FOLDER = "app/(march)/pausecon-london-2027/_components";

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
      file: `${FOLDER}/PauseConHero.tsx`,
      variants: [{ label: "The opening, with the five days under it", render: () => inFrame(<PauseConHero />) }],
    },
    {
      name: "SignUpButton",
      file: `${FOLDER}/SignUpButton.tsx`,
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
      name: "PauseConAbout",
      file: `${FOLDER}/PauseConAbout.tsx`,
      variants: [{ label: "What it is, and who it's for", render: () => inFrame(<PauseConAbout />) }],
    },
    {
      name: "PauseConExpect",
      file: `${FOLDER}/PauseConAbout.tsx`,
      variants: [{ label: "What to expect, three across", render: () => inFrame(<PauseConExpect />) }],
    },
    {
      name: "PauseConLogistics",
      file: `${FOLDER}/PauseConLogistics.tsx`,
      variants: [{ label: "The logistics, two across", render: () => inFrame(<PauseConLogistics />) }],
    },
    {
      name: "PauseConHowTo",
      file: `${FOLDER}/PauseConLogistics.tsx`,
      variants: [{ label: "How to sign up, on the darker cream", render: () => inFrame(<PauseConHowTo />) }],
    },
    {
      name: "PauseConProgramme",
      file: `${FOLDER}/PauseConProgramme.tsx`,
      variants: [{ label: "The programme, a row a day", render: () => inFrame(<PauseConProgramme />) }],
    },
    {
      name: "PauseConSpeakers",
      file: `${FOLDER}/PauseConSpeakers.tsx`,
      variants: [{ label: "Past speakers, two with a name alone", render: () => inFrame(<PauseConSpeakers />) }],
    },
    {
      name: "PauseConQuestions",
      file: `${FOLDER}/PauseConSpeakers.tsx`,
      variants: [{ label: "Where to send questions", render: () => inFrame(<PauseConQuestions />) }],
    },
    {
      name: "PauseConSignUp",
      file: `${FOLDER}/PauseConSignUp.tsx`,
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
      file: `${FOLDER}/SignUpForm.tsx`,
      variants: [{ label: "The form, whose sending logs what it's sent", render: () => <SignUpFormExample /> }],
    },
    {
      name: "SignUpDone",
      file: `${FOLDER}/SignUpDone.tsx`,
      variants: [
        {
          label: "A day registered, one waiting for approval, one Luma didn't take, and a bed asked for",
          render: () => card(<SignUpDone result={SIGNED_UP_EXAMPLE} />),
        },
        {
          label: "One day, and nothing for staff to decide",
          render: () =>
            card(
              <SignUpDone
                result={{ ok: true, days: SIGNED_UP_EXAMPLE.days.slice(0, 1), bed: false, waiting: false }}
              />,
            ),
        },
      ],
    },
    {
      name: "SignUpAlready",
      file: `${FOLDER}/SignUpAlready.tsx`,
      variants: [{ label: "To someone whose email has signed up already", render: () => card(<SignUpAlready />) }],
    },
  ],
};
