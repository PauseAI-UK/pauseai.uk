// Bubble in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import Bubble, { BubbleBox, Tip } from "@/components/ui/Bubble";
import IconButton, { CrossIcon } from "@/components/ui/IconButton";
import StaffPage from "@/app/(staff)/staff/_components/ui/StaffPage";
import { bubbleTrigger } from "@/components/ui/bubble-trigger";

export const bubbleGallery: Example[] = [
  {
    name: "Bubble",
    file: "components/ui/Bubble.tsx",
    variants: [
      {
        label: "A button that opens a form or a few words, pointing to it",
        render: () => (
          <StaffPage as="div">
            <Bubble id="example-bubble" label="Edit">
              <p>A small form</p>
            </Bubble>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "BubbleBox",
    file: "components/ui/Bubble.tsx",
    variants: [
      {
        label: "The bubble alone, for a button of its own look",
        render: () => (
          <StaffPage as="div">
            <button type="button" {...bubbleTrigger("example-bubble-box")}>
              ?
            </button>
            <BubbleBox id="example-bubble-box">
              <p>A few words</p>
            </BubbleBox>
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "Tip",
    file: "components/ui/Bubble.tsx",
    variants: [
      {
        label: "A few words on a button with only an icon, and on a mark, shown on hover, focus or a tap",
        render: () => (
          <StaffPage as="div">
            <p>
              <Tip words="Remove place">
                <IconButton look="outline" size={22} aria-label="Remove place">
                  <CrossIcon size={12} />
                </IconButton>
              </Tip>{" "}
              <Tip words="Only for those who signed the Frontier AI letter" plain>
                <span>Some recipients</span>
              </Tip>
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
