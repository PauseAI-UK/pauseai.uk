// Choices in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import Choices, { ChoiceDetail } from "./Choices";
import StaffPage from "./StaffPage";

const EXAMPLE_NATIONS = [
  {
    name: "nation",
    label: "Nation",
    repeat: true,
    options: [
      { value: "england", label: "England" },
      { value: "scotland", label: "Scotland" },
      { value: "wales", label: "Wales" },
      { value: "ireland", label: "Northern Ireland" },
    ],
  },
];

/** Events to pick from, each with its day said quietly after its name. */
const EXAMPLE_EVENTS = [
  { value: "evt-1", label: "PauseAI London March", detail: "14 Feb 2026" },
  { value: "evt-2", label: "Leeds social", detail: "20 Oct 2026" },
];

export const choicesGallery: Example[] = [
  {
    name: "Choices",
    file: "app/(staff)/staff/_components/ui/Choices.tsx",
    variants: [
      {
        label: "A filter's choices, one chosen",
        render: () => (
          <StaffPage as="div">
            <Choices options={EXAMPLE_NATIONS[0].options} current={["wales"]} href={() => "#"} />
          </StaffPage>
        ),
      },
      {
        label: "Choices with a detail after each, one chosen",
        render: () => (
          <StaffPage as="div">
            <Choices options={EXAMPLE_EVENTS} current={["evt-1"]} href={() => "#"} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ChoiceDetail",
    file: "app/(staff)/staff/_components/ui/Choices.tsx",
    variants: [
      {
        label: "A choice's words, its day said quietly after them",
        render: () => (
          <StaffPage as="div">
            <p>
              Back the pause
              <ChoiceDetail detail="3 Nov 2026" />
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
