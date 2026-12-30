// MessageFromOwnWhatsApp in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts
// group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { MessageFromOwnWhatsAppExample } from "./WaitingRoom.gallery.client";
import { exampleHeld, exampleLetInByStaff } from "./WaitingRoom.examples";

export const messageFromOwnWhatsAppGallery: Example[] = [
  {
    name: "MessageFromOwnWhatsApp",
    file: "app/(staff)/staff/_components/broadcasts/MessageFromOwnWhatsApp.tsx",
    variants: [
      {
        label: "In Approve's place, for someone held who last wrote over a day ago",
        render: () => (
          <StaffPage as="div">
            <MessageFromOwnWhatsAppExample person={exampleHeld} />
          </StaffPage>
        ),
      },
      {
        label: "For someone approved whom our number's link didn't reach",
        render: () => (
          <StaffPage as="div">
            <MessageFromOwnWhatsAppExample person={exampleLetInByStaff} />
          </StaffPage>
        ),
      },
    ],
  },
];
