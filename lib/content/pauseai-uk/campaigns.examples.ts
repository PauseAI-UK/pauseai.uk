import { FRONTIER_AI_LETTER_ASK, type AskKind } from "@/lib/asks/asks";
import type { CampaignKind } from "@/lib/campaign-kinds";
import { CODE_CAMPAIGNS } from "./campaigns";

/**
 * The code's campaigns' rows, in the code's order, as the migrations make
 * them, for the tests and the gallery: the letter to the PM makes its ask,
 * and the bill and Pause superintelligence make none. None has a second send.
 */
export const exampleCampaignRows: [ExampleRow, ExampleRow, ExampleRow] = [
  {
    slug: CODE_CAMPAIGNS[0],
    title: "Regulate AI developers now",
    ask: FRONTIER_AI_LETTER_ASK,
    askKind: "letter",
    kind: "code",
    secondSendAt: null,
  },
  {
    slug: CODE_CAMPAIGNS[1],
    title: "Support the Artificial Superintelligence Bill",
    ask: null,
    askKind: null,
    kind: "code",
    secondSendAt: null,
  },
  {
    slug: CODE_CAMPAIGNS[2],
    title: "Pause superintelligence",
    ask: null,
    askKind: null,
    kind: "code",
    secondSendAt: null,
  },
];

type ExampleRow = {
  slug: string;
  title: string;
  ask: string | null;
  askKind: AskKind | null;
  kind: CampaignKind;
  secondSendAt: Date | null;
};
