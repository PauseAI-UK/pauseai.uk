// SupporterSignatures in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff
// supporters group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-supporters.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import StaffPage from "../ui/StaffPage";
import SupporterSignatures from "./SupporterSignatures";
import { exampleSignatures } from "./SupporterSignatures.examples";

export const supporterSignaturesGallery: Example[] = [
  {
    name: "SupporterSignatures",
    file: "app/(staff)/staff/_components/open-letters/SupporterSignatures.tsx",
    variants: [
      {
        label: "Named, and not",
        render: () => (
          <StaffPage as="div">
            <SupporterSignatures organisation={DEFAULT_ORGANISATION} signatures={exampleSignatures} />
          </StaffPage>
        ),
      },
    ],
  },
];
