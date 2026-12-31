// An open letter's page, its form and the page its emailed link opens
// (app/(sites)/pauseai-uk/(site)/_components/open-letter/).
import Crowd from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/Crowd";
import { exampleSignatures } from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/OpenLetter.examples";
import { Signatories } from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/OpenLetterPage";
import ProsePage from "@/components/ui/ProsePage";
import type { Group } from "../_components/types";
import SignedBanner from "@/app/(sites)/pauseai-uk/(site)/_components/open-letter/SignedBanner";
import { ConfirmSignatureExample, OpenLetterPageExample, SignFormExample } from "./open-letter.client";

export const openLetter: Group = {
  id: "open-letter",
  title: "Open letters",
  examples: [
    {
      name: "OpenLetterPage",
      file: "app/(sites)/pauseai-uk/(site)/_components/open-letter/OpenLetterPage.tsx",
      variants: [{ label: "Three signatures", render: () => <OpenLetterPageExample /> }],
    },
    {
      name: "Crowd",
      file: "app/(sites)/pauseai-uk/(site)/_components/open-letter/Crowd.tsx",
      variants: [
        {
          label: "Six hundred signatures",
          render: () => (
            <div style={{ background: "rgb(var(--amber-rgb))" }}>
              <Crowd name="cambridge" spells={["PAUSEAI", "CAMBRIDGE"]} signatures={{ count: 600, named: [] }} />
            </div>
          ),
        },
        {
          label: "In Oxford's gowns",
          render: () => (
            <div style={{ background: "rgb(var(--amber-rgb))" }}>
              <Crowd name="oxford" spells={["PAUSEAI", "OXFORD"]} signatures={{ count: 60, named: [] }} />
            </div>
          ),
        },
      ],
    },
    {
      name: "Signatories",
      file: "app/(sites)/pauseai-uk/(site)/_components/open-letter/OpenLetterPage.tsx",
      variants: [
        {
          label: "With prominent signatories",
          render: () => (
            <Signatories
              signatures={exampleSignatures}
              contact="cambridge@example.com"
              prominent={[
                { name: "Prof. Alex Example", role: "Professor of Examples", quote: "An example of their words." },
                { name: "Dr Robin Example", role: "Fellow in Examples", quote: null },
              ]}
            />
          ),
        },
      ],
    },
    {
      name: "SignedBanner",
      file: "app/(sites)/pauseai-uk/(site)/_components/open-letter/SignedBanner.tsx",
      variants: [{ label: "Just signed", render: () => <SignedBanner /> }],
    },
    {
      name: "SignForm",
      file: "app/(sites)/pauseai-uk/(site)/_components/open-letter/SignForm.tsx",
      variants: [{ label: "With no Turnstile", render: () => <SignFormExample /> }],
    },
    {
      name: "ConfirmSignature",
      file: "app/(sites)/pauseai-uk/(site)/_components/open-letter/ConfirmSignature.tsx",
      variants: [
        {
          label: "A link that works",
          render: () => (
            <ProsePage>
              <ConfirmSignatureExample works />
            </ProsePage>
          ),
        },
        {
          label: "A link that's run out",
          render: () => (
            <ProsePage>
              <ConfirmSignatureExample works={false} />
            </ProsePage>
          ),
        },
      ],
    },
  ],
};
