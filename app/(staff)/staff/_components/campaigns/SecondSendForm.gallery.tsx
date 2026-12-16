// SecondSendForm in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff mailings and
// events group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { SecondSendFormExample } from "./SecondSendForm.gallery.client";

export const secondSendFormGallery: Example[] = [
  {
    name: "SecondSendForm",
    file: "app/(staff)/staff/_components/campaigns/SecondSendForm.tsx",
    variants: [
      {
        label: "None set yet",
        render: () => (
          <StaffPage as="div">
            <SecondSendFormExample at={null} opening={null} />
          </StaffPage>
        ),
      },
      {
        label: "Set: when, and the opening line",
        render: () => (
          <StaffPage as="div">
            <SecondSendFormExample
              at={new Date("2027-01-04T08:00:00Z")}
              opening="Dear MP, I wrote to you last month about superintelligence. I'm writing again as it matters."
            />
          </StaffPage>
        ),
      },
    ],
  },
];
