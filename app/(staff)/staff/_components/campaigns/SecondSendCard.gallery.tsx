// SecondSendCard in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff mailings and
// events group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import StaffPage from "../ui/StaffPage";
import SecondSendCard from "./SecondSendCard";

const PATH = "/staff/supporters/campaigns/pause-superintelligence";

export const secondSendCardGallery: Example[] = [
  {
    name: "SecondSendCard",
    file: "app/(staff)/staff/_components/campaigns/SecondSendCard.tsx",
    variants: [
      {
        label: "None set yet",
        render: () => (
          <StaffPage as="div">
            <SecondSendCard
              secondSend={{ at: null, opening: null, counts: {} }}
              path={PATH}
              organisation={DEFAULT_ORGANISATION}
            />
          </StaffPage>
        ),
      },
      {
        label: "Set, its opening line, and how many letters will go again, were cancelled, and went",
        render: () => (
          <StaffPage as="div">
            <SecondSendCard
              secondSend={{
                at: new Date("2027-01-04T08:00:00Z"),
                opening: "Dear MP, I wrote to you last month about superintelligence. I'm writing again as it matters.",
                counts: { wanted: 41, declined: 6, cancelled: 3, sent: 12 },
              }}
              path={PATH}
              organisation={DEFAULT_ORGANISATION}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
