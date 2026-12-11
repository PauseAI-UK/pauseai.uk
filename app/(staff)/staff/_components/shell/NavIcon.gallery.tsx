// NavIcon in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff kit
// group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import NavIcon from "./NavIcon";

export const navIconGallery: Example[] = [
  {
    name: "NavIcon",
    file: "app/(staff)/staff/_components/shell/NavIcon.tsx",
    variants: [
      {
        label: "Each page's icon, and Log out's",
        render: () => (
          <StaffPage as="div">
            <p>
              {(
                [
                  "home",
                  "supporters/people",
                  "supporters/campaigns",
                  "admin/sent-emails",
                  "supporters/blocked-addresses",
                  "politicians/people",
                  "politicians/asks",
                  "politicians/mailings",
                  "politicians/correspondence",
                  "politicians/addresses-to-fix",
                  "admin/scheduled-jobs",
                  "admin/accounts",
                  "admin/audit-log",
                  "logout",
                ] as const
              ).map((id) => (
                <NavIcon key={id} id={id} />
              ))}
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
