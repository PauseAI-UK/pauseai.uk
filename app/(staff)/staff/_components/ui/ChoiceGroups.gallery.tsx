// ChoiceGroups in the component gallery (app/(tools)/gallery/), in the staff interface: its kit (app/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import ChoiceGroups, { ChoiceGroup, LoneChoice } from "./ChoiceGroups";
import Choices from "./Choices";
import Menu from "./Menu";
import StaffPage from "./StaffPage";

const NATIONS = [
  { value: "england", label: "England" },
  { value: "scotland", label: "Scotland" },
  { value: "wales", label: "Wales" },
];
const PARTIES = [
  { value: "example", label: "Example Party" },
  { value: "other", label: "Another Party" },
];

const file = "app/(staff)/staff/_components/ui/ChoiceGroups.tsx";

export const choiceGroupsGallery: Example[] = [
  {
    name: "ChoiceGroups",
    file,
    variants: [
      {
        label: "In a menu, under a heading: press a group for its choices, and another closes it",
        render: () => (
          <StaffPage as="div">
            <Menu id="example-choice-groups" label="Choose">
              <ChoiceGroups heading="Everyone except…">
                <ChoiceGroup name="example-choice-groups" label="Nation">
                  <Choices options={NATIONS} current={[]} href={() => "#"} />
                </ChoiceGroup>
                <ChoiceGroup name="example-choice-groups" label="Party">
                  <Choices options={PARTIES} current={[]} href={() => "#"} />
                </ChoiceGroup>
              </ChoiceGroups>
            </Menu>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ChoiceGroup",
    file,
    variants: [
      {
        label: "With how many choices it has after its name, and a long name that wraps",
        render: () => (
          <StaffPage as="div">
            <Menu id="example-choice-group" label="Choose">
              <ChoiceGroups>
                <ChoiceGroup name="example-choice-group" label="Nation" detail="3 to choose from">
                  <Choices options={NATIONS} current={[]} href={() => "#"} />
                </ChoiceGroup>
                <ChoiceGroup
                  name="example-choice-group"
                  label="A letter to the Prime Minister in support of the Artificial Superintelligence Bill"
                  detail="2 to choose from"
                >
                  <Choices options={PARTIES} current={[]} href={() => "#"} />
                </ChoiceGroup>
              </ChoiceGroups>
            </Menu>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "LoneChoice",
    file,
    variants: [
      {
        label: "A group of one, chosen from its row, over a group that opens",
        render: () => (
          <StaffPage as="div">
            <Menu id="example-lone-choice" label="Choose">
              <ChoiceGroups>
                <LoneChoice label="have an MP" detail="212 recipients" />
                <ChoiceGroup name="example-lone-choice" label="Nation" detail="3 to choose from">
                  <Choices options={NATIONS} current={[]} href={() => "#"} />
                </ChoiceGroup>
              </ChoiceGroups>
            </Menu>
          </StaffPage>
        ),
      },
    ],
  },
];
