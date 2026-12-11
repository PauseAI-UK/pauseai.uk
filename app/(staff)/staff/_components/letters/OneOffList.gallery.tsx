// OneOffList in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff letters group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-letters.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { OneOffTable } from "./OneOffList";
import StaffPage from "../ui/StaffPage";
import { exampleOneOffs } from "./OneOffList.examples";

export const oneOffListGallery: Example[] = [
  {
    name: "OneOffTable",
    file: "app/(staff)/staff/_components/letters/OneOffList.tsx",
    variants: [
      {
        label: "On a person's page",
        render: () => (
          <StaffPage as="div">
            <OneOffTable organisation={DEFAULT_ORGANISATION} threads={exampleOneOffs} />
          </StaffPage>
        ),
      },
    ],
  },
];
