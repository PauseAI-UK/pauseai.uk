// ChoiceCards in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "./StaffPage";
import { ChoiceCardsExample } from "./ChoiceCards.gallery.client";

export const choiceCardsGallery: Example[] = [
  {
    name: "ChoiceCards",
    file: "app/(staff)/staff/_components/ui/ChoiceCards.tsx",
    variants: [
      {
        label: "Two choices, the second picked; with icons, they're SignupKindChoice's",
        render: () => (
          <StaffPage as="div">
            <ChoiceCardsExample />
          </StaffPage>
        ),
      },
    ],
  },
];
