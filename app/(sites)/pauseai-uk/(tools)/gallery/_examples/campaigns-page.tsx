// A campaign's page (app/(sites)/pauseai-uk/(site)/campaigns/_components/): its heading, the
// case for it, its documents, the form's section, the signatories, and the
// events after a letter.
import AfterSending from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/AfterSending";
import CampaignContext from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignContext";
import CampaignMap from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignMap";
import { exampleMap } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignMap.examples";
import PauseConLobby from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/PauseConLobby";
import CampaignDocs, { DocCard } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignDocs";
import CampaignHero, { HeroBand } from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignHero";
import Signatories from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/Signatories";
import SignatoriesList from "@/app/(sites)/pauseai-uk/(site)/campaigns/_components/SignatoriesList";
import type { Group } from "../_components/types";
import {
  EmailYourMpSectionExample,
  MovedOnHeroExample,
  MovedOnNoticeExample,
  NearbyEventsExample,
  NearbyEventsOnlineExample,
} from "./campaigns-page.client";
import { AfterSendingExample, SecondSendChoiceExample } from "./campaign-write.client";

const LETTER = {
  file: "Frontier-AI-Open-Letter.pdf",
  kind: "Open letter",
  title: "An Example Letter",
  cta: "Read the letter →",
};
const BRIEFING = {
  file: "Frontier-AI-Risks-Policy-Briefing.pdf",
  kind: "Policy briefing",
  title: "An Example Briefing",
  cta: "Read the briefing →",
};

export const campaignsPage: Group = {
  id: "campaigns-page",
  title: "A campaign's page",
  examples: [
    {
      name: "CampaignHero",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignHero.tsx",
      variants: [
        {
          label: "A title and the button down to the form",
          render: () => <CampaignHero title="An Example Campaign" campaignSlug="regulate-letter-pm" />,
        },
        { label: "Moved on from another campaign's page", render: () => <MovedOnHeroExample /> },
      ],
    },
    {
      name: "HeroBand",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignHero.tsx",
      variants: [
        {
          label: "A campaign's page",
          render: () => (
            <HeroBand>
              <h1>An Example Campaign</h1>
              <p>A line under the heading.</p>
            </HeroBand>
          ),
        },
        {
          label: "A step, in one centred column",
          render: () => (
            <HeroBand step>
              <h1>An example step</h1>
              <p>What follows the heading, the letter&rsquo;s width.</p>
            </HeroBand>
          ),
        },
      ],
    },
    {
      name: "MovedOnNotice",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/MovedOnNotice.tsx",
      variants: [{ label: "Saying why the page moved on", render: () => <MovedOnNoticeExample /> }],
    },
    {
      name: "CampaignContext",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignContext.tsx",
      variants: [
        {
          label: "Paragraphs",
          render: () => (
            <CampaignContext>
              <p>An example paragraph on why the campaign matters.</p>
              <p>
                A second, longer paragraph, which carries on for a while so that it wraps onto more than one line at the
                width of the page&rsquo;s reading column.
              </p>
            </CampaignContext>
          ),
        },
      ],
    },
    {
      name: "CampaignDocs",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignDocs.tsx",
      variants: [
        {
          label: "Two documents",
          render: () => (
            <CampaignDocs>
              <DocCard {...LETTER} />
              <DocCard {...BRIEFING} />
            </CampaignDocs>
          ),
        },
      ],
    },
    {
      name: "DocCard",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignDocs.tsx",
      variants: [
        {
          label: "One document, its first page and title",
          render: () => (
            <div className="container" style={{ maxWidth: 480 }}>
              <DocCard {...LETTER} />
            </div>
          ),
        },
        {
          label: "A title alone, with no kind or call to action",
          render: () => (
            <div className="container" style={{ maxWidth: 480 }}>
              <DocCard file={LETTER.file} title="An Example Document" />
            </div>
          ),
        },
      ],
    },
    {
      name: "EmailYourMpSection",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/EmailYourMpSection.tsx",
      variants: [{ label: "The form's section, with the test MPs", render: () => <EmailYourMpSectionExample /> }],
    },
    {
      name: "Signatories",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/Signatories.tsx",
      variants: [{ label: "The section, from the database", render: () => <Signatories /> }],
    },
    {
      name: "SignatoriesList",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/SignatoriesList.tsx",
      variants: [
        {
          label: "The list alone, from the database",
          render: () => (
            <div className="container">
              <SignatoriesList />
            </div>
          ),
        },
      ],
    },
    {
      name: "NearbyEvents",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/NearbyEvents.tsx",
      variants: [
        { label: "Near the sender, and online", render: () => <NearbyEventsExample /> },
        { label: "Not knowing where the sender is: online only", render: () => <NearbyEventsOnlineExample /> },
      ],
    },
    {
      name: "CampaignMap",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/CampaignMap.tsx",
      variants: [
        {
          label: "Every constituency, coloured by its letters, with the totals and the legend",
          render: () => (
            <div className="container">
              <CampaignMap map={exampleMap} />
            </div>
          ),
        },
      ],
    },
    {
      name: "SecondSendChoice",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/SecondSendChoice.tsx",
      variants: [{ label: "On Check your letter: send it again, or once", render: () => <SecondSendChoiceExample /> }],
    },
    {
      name: "AfterSending",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/AfterSending.tsx",
      variants: [
        {
          label: "Asks the server for a letter's key, and shows nothing until it answers: as AfterSendingView, below",
          render: () => <AfterSending writerKey="00000000-0000-4000-8000-000000000000" />,
        },
      ],
    },
    {
      name: "AfterSendingView",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/AfterSending.tsx",
      variants: [
        { label: "Going again, with Cancel", render: () => <AfterSendingExample state="wanted" /> },
        { label: "Cancelled, with the button to ask again", render: () => <AfterSendingExample state="cancelled" /> },
      ],
    },
    {
      name: "PauseConLobby",
      file: "app/(sites)/pauseai-uk/(site)/campaigns/_components/PauseConLobby.tsx",
      variants: [
        {
          label: "Under the thanks, before the lobby day",
          render: () => (
            <div className="container">
              <PauseConLobby at={new Date("2027-01-05T08:00:00Z")} />
            </div>
          ),
        },
      ],
    },
  ],
};
