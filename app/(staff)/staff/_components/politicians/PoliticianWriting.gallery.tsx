// PoliticianWriting in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff politicians group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-politicians.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { PoliticianEmail } from "./PoliticianWriting";
import { AddressesBubbleExample, SalutationBubbleExample } from "./PoliticianWriting.gallery.client";

export const politicianWritingGallery: Example[] = [
  {
    name: "PoliticianEmail",
    file: "app/(staff)/staff/_components/politicians/PoliticianWriting.tsx",
    variants: [
      {
        label: "A long one cut short, which unfolds, then a short one whole",
        render: () => (
          <StaffPage as="div">
            <p>
              <PoliticianEmail email="constituency.office.correspondence@parliament.example.com" />
            </p>
            <p>
              <PoliticianEmail email="jane.smith@example.com" />
            </p>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "SalutationBubble",
    file: "app/(staff)/staff/_components/politicians/PoliticianWriting.tsx",
    variants: [
      { label: "A salutation, with its Change", render: () => <SalutationBubbleExample result={{ ok: true }} /> },
      {
        label: "One made from their name, which says so",
        render: () => <SalutationBubbleExample fromName result={{ ok: true }} />,
      },
    ],
  },
  {
    name: "AddressesBubble",
    file: "app/(staff)/staff/_components/politicians/PoliticianWriting.tsx",
    variants: [
      {
        label: "An MP's email, its bubble open to change it, with their other addresses",
        render: () => (
          <StaffPage as="div">
            <AddressesBubbleExample result={{ ok: true }} />
          </StaffPage>
        ),
      },
      {
        label: "A Lord with no email, to set one",
        render: () => (
          <StaffPage as="div">
            <AddressesBubbleExample lord result={{ ok: false, reason: "shared" }} />
          </StaffPage>
        ),
      },
    ],
  },
];
