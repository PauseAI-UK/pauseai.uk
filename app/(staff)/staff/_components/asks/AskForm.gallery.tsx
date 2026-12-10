// AskForm in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff politicians group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-politicians.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { AskFormExample } from "./AskForm.gallery.client";

export const askFormGallery: Example[] = [
  {
    name: "AskForm",
    file: "app/(staff)/staff/_components/asks/AskForm.tsx",
    variants: [
      {
        label: "A new ask",
        render: () => (
          <StaffPage as="div">
            <AskFormExample ask="new" />
          </StaffPage>
        ),
      },
      {
        label: "One staff added, which nobody has answered: Delete pressed twice",
        render: () => (
          <StaffPage as="div">
            <AskFormExample ask="added" />
          </StaffPage>
        ),
      },
      {
        label: "One politicians have answered: its kind fixed, and it can't be deleted",
        render: () => (
          <StaffPage as="div">
            <AskFormExample ask="answered" />
          </StaffPage>
        ),
      },
      {
        label: "One the site's code names, which can be changed but not deleted",
        render: () => (
          <StaffPage as="div">
            <AskFormExample ask="named" />
          </StaffPage>
        ),
      },
    ],
  },
];
