// StaffNav in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff kit
// group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { OrganisationPages } from "@/components/layout/StaffShell";
import { permissionsAt, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import StaffPage from "../ui/StaffPage";
import StaffNav, { type StaffPage as StaffPageName } from "./StaffNav";

// Every page the navigation can mark as current, so a new one is a type error until it's here.
const PAGES: Record<StaffPageName, true> = {
  home: true,
  me: true,
  "supporters/people": true,
  "supporters/import-sign-ups": true,
  "supporters/waiting-room": true,
  "supporters/campaigns": true,
  "supporters/broadcasts": true,
  "admin/sent-emails": true,
  "outreach/events": true,
  "outreach/conferences": true,
  "outreach/press": true,
  "supporters/blocked-addresses": true,
  "politicians/people": true,
  "politicians/asks": true,
  "politicians/mailings": true,
  "politicians/correspondence": true,
  "politicians/addresses-to-fix": true,
  "admin/scheduled-jobs": true,
  "admin/audit-log": true,
  "admin/errors": true,
  "admin/keys": true,
  "admin/accounts": true,
};

export const staffNavGallery: Example[] = [
  {
    name: "StaffNav",
    file: "app/(staff)/staff/_components/shell/StaffNav.tsx",
    variants: [
      {
        label: "On the login page: the title alone",
        render: () => (
          <StaffPage as="div">
            <StaffNav />
          </StaffPage>
        ),
      },
      {
        label: "For someone with Asks, Waiting room and all of Outreach ticked: those parts alone",
        render: () => (
          <StaffPage as="div">
            <StaffNav
              email="jo@pauseai.uk"
              permissions={["outreach", "politicians/asks", "supporters/waiting-room"]}
              current="politicians/asks"
            />
          </StaffPage>
        ),
      },
      {
        label: "With the supporters permission",
        render: () => (
          <StaffPage as="div">
            <StaffNav email="jo@pauseai.uk" permissions={["supporters"]} current="supporters/campaigns" />
          </StaffPage>
        ),
      },
      {
        label: "An organisation with a picture of its name and few parts: Safe AI Alliance US's, in its accent",
        render: () => (
          <OrganisationPages organisation={ALLIANCE_ORGANISATION}>
            <StaffPage as="div">
              <StaffNav
                email="jo@pauseai.uk"
                permissions={permissionsAt(ALLIANCE_ORGANISATION, ["supporters", "admin"])}
                current="supporters/people"
                waiting={{ "admin/scheduled-jobs": { yours: 2, others: 0 } }}
              />
            </StaffPage>
          </OrganisationPages>
        ),
      },
      {
        label: "Its login page: the picture of its name, then Staff",
        render: () => (
          <OrganisationPages organisation={ALLIANCE_ORGANISATION}>
            <StaffPage as="div">
              <StaffNav />
            </StaffPage>
          </OrganisationPages>
        ),
      },
      {
        label: "With pages they first saw in the last few days marked new",
        render: () => (
          <StaffPage as="div">
            <StaffNav
              email="jo@pauseai.uk"
              permissions={["supporters", "admin"]}
              fresh={["supporters/campaigns", "admin/sent-emails"]}
            />
          </StaffPage>
        ),
      },
      {
        label: "For an admin, on each page",
        render: () => (
          <StaffPage as="div">
            <div style={{ display: "grid", gap: 24 }}>
              {(Object.keys(PAGES) as StaffPageName[]).map((current) => (
                <StaffNav key={current} email="jo@pauseai.uk" permissions={["admin", "supporters"]} current={current} />
              ))}
            </div>
          </StaffPage>
        ),
      },
    ],
  },
];
