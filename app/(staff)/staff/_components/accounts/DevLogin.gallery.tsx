// DevLogin in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin
// group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { accountsCopy } from "./copy";
import DevLogin from "./DevLogin";
import LoginCard from "./LoginCard";
import LoginForm from "./LoginForm";

export const devLoginGallery: Example[] = [
  {
    name: "DevLogin",
    file: "app/(staff)/staff/_components/accounts/DevLogin.tsx",
    variants: [
      {
        label: "Under the login card, in a fixture build only",
        render: () => (
          <StaffPage as="div">
            <LoginCard title={accountsCopy.login.title}>
              <LoginForm domains={["pauseai.uk"]} />
            </LoginCard>
            <DevLogin
              accounts={[
                { email: "admin@pauseai.uk", permissions: ["admin", "outreach", "politicians", "supporters"] },
                { email: "jo@pauseai.uk", role: accountsCopy.devLogin.lettersInbox, permissions: ["supporters"] },
                { email: "samuel.whitlock@pauseai.uk", permissions: [] },
                { email: "nobody@pauseai.uk" },
              ]}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
