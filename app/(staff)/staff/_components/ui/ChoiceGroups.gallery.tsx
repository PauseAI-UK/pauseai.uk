// ChoiceGroups in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import ChoiceGroups, { ChoiceGroup, LoneChoice } from "./ChoiceGroups";
import Choices from "./Choices";
import { menuClass } from "./Menu";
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

export const choiceGroupsGallery: Example[] = [
  {
    name: "ChoiceGroups",
    file: "app/(staff)/staff/_components/ui/ChoiceGroups.tsx",
    variants: [
      {
        label: "In a menu's box, under a heading: press a group for its choices, and another closes it",
        render: () => (
          <StaffPage as="div">
            <div className={menuClass}>
              <ChoiceGroups heading="Everyone except…">
                <ChoiceGroup name="example-choice-groups" label="Nation">
                  <Choices options={NATIONS} current={[]} href={() => "#"} />
                </ChoiceGroup>
                <ChoiceGroup name="example-choice-groups" label="Party">
                  <Choices options={PARTIES} current={[]} href={() => "#"} />
                </ChoiceGroup>
              </ChoiceGroups>
            </div>
          </StaffPage>
        ),
      },
      {
        label: "With a group whose choices are groups, set in under it",
        render: () => (
          <StaffPage as="div">
            <div className={menuClass}>
              <ChoiceGroups heading="Only those who…">
                <ChoiceGroup name="example-choice-within" label="Nation">
                  <Choices options={NATIONS} current={[]} href={() => "#"} />
                </ChoiceGroup>
                <ChoiceGroup name="example-choice-within" label="Where they stand" detail="2 to choose from">
                  <ChoiceGroups within>
                    <ChoiceGroup name="example-choice-within-in" label="Party">
                      <Choices options={PARTIES} current={[]} href={() => "#"} />
                    </ChoiceGroup>
                    <ChoiceGroup name="example-choice-within-in" label="Nation, again">
                      <Choices options={NATIONS} current={[]} href={() => "#"} />
                    </ChoiceGroup>
                  </ChoiceGroups>
                </ChoiceGroup>
              </ChoiceGroups>
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ChoiceGroup",
    file: "app/(staff)/staff/_components/ui/ChoiceGroups.tsx",
    variants: [
      {
        label: "With how many choices it has after its name, and a long name that wraps",
        render: () => (
          <StaffPage as="div">
            <div className={menuClass}>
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
            </div>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "LoneChoice",
    file: "app/(staff)/staff/_components/ui/ChoiceGroups.tsx",
    variants: [
      {
        label: "A group of one, chosen from its row, over a group that opens",
        render: () => (
          <StaffPage as="div">
            <div className={menuClass}>
              <ChoiceGroups>
                <LoneChoice label="have an MP" detail="212 recipients" />
                <ChoiceGroup name="example-lone-choice" label="Nation" detail="3 to choose from">
                  <Choices options={NATIONS} current={[]} href={() => "#"} />
                </ChoiceGroup>
              </ChoiceGroups>
            </div>
          </StaffPage>
        ),
      },
    ],
  },
];
