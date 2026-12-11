// BlockHistory in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff letters group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-letters.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import BlockHistory from "./BlockHistory";
import { exampleBroadcastBlock, exampleNumber } from "./BlocksTable.examples";

export const blockHistoryGallery: Example[] = [
  {
    name: "BlockHistory",
    file: "app/(staff)/staff/_components/oversight/BlockHistory.tsx",
    variants: [
      {
        label: "A number's: the text WhatsApp refused, and an earlier unblock",
        render: () => (
          <StaffPage as="div">
            <BlockHistory organisation={DEFAULT_ORGANISATION} block={exampleNumber} />
          </StaffPage>
        ),
      },
      {
        label: "An address's: a hard bounce, and a soft one found in a mailbox",
        render: () => (
          <StaffPage as="div">
            <BlockHistory organisation={DEFAULT_ORGANISATION} block={exampleBroadcastBlock} />
          </StaffPage>
        ),
      },
    ],
  },
];
