// CornerActions in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff interface: its kit (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-kit.tsx).
import { staffHref } from "@/lib/staff-links";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import CornerActions, { cornerActionClass } from "./CornerActions";
import ExternalLink from "./ExternalLink";
import StaffLink from "./StaffLink";
import StaffPage from "./StaffPage";

export const cornerActionsGallery: Example[] = [
  {
    name: "CornerActions",
    file: "app/(staff)/staff/_components/ui/CornerActions.tsx",
    variants: [
      {
        label: "A link out, a link and a button, joined",
        render: () => (
          <StaffPage as="div">
            <CornerActions>
              <ExternalLink href="https://luma.com/event/manage/evt-example" className={cornerActionClass}>
                Edit on Luma
              </ExternalLink>
              <StaffLink href={staffHref.editAsk("example")} className={cornerActionClass}>
                Edit
              </StaffLink>
              <button type="button" className={cornerActionClass}>
                Copy
              </button>
            </CornerActions>
          </StaffPage>
        ),
      },
      {
        label: "One alone",
        render: () => (
          <StaffPage as="div">
            <CornerActions>
              <StaffLink href={staffHref.editAsk("example")} className={cornerActionClass}>
                Edit
              </StaffLink>
            </CornerActions>
          </StaffPage>
        ),
      },
    ],
  },
];
