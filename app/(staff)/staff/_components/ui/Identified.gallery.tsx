// Identified in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { TextInput } from "@/components/ui/Controls";
import { Field } from "@/components/ui/Field";
import Identified from "./Identified";
import StaffPage from "./StaffPage";

export const identifiedGallery: Example[] = [
  {
    name: "Identified",
    file: "app/(staff)/staff/_components/ui/Identified.tsx",
    variants: [
      {
        label: "A title, and the identifier it gives",
        render: () => (
          <StaffPage as="div">
            <Identified slug="giant-pause-button">
              <Field label="Title">
                <TextInput defaultValue="Giant pause button" />
              </Field>
            </Identified>
          </StaffPage>
        ),
      },
      {
        label: "Before a title's typed: nothing under it",
        render: () => (
          <StaffPage as="div">
            <Identified slug={undefined}>
              <Field label="Title">
                <TextInput />
              </Field>
            </Identified>
          </StaffPage>
        ),
      },
    ],
  },
];
