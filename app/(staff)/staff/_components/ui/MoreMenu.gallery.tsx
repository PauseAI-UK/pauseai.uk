// MoreMenu in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { menuItemClass } from "./Menu";
import MoreMenu from "./MoreMenu";
import StaffPage from "./StaffPage";

export const moreMenuGallery: Example[] = [
  {
    name: "MoreMenu",
    file: "app/(staff)/staff/_components/ui/MoreMenu.tsx",
    variants: [
      {
        label: "⋯, whose menu holds what else can be done: two links here",
        render: () => (
          <StaffPage as="div">
            <MoreMenu id="more-example" name="More">
              <a className={menuItemClass} href="#copy">
                Copy
              </a>
              <a className={menuItemClass} href="#edit">
                Edit
              </a>
            </MoreMenu>
          </StaffPage>
        ),
      },
    ],
  },
];
