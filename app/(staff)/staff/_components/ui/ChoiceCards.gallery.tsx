// ChoiceCards in the component gallery (app/(tools)/gallery/), in the staff interface: its kit (app/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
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
