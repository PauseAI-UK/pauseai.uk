// Tabs in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "./StaffPage";
import Tabs from "./Tabs";
import { ButtonTabsExample } from "./Tabs.gallery.client";

export const tabsGallery: Example[] = [
  {
    name: "Tabs",
    file: "app/(staff)/staff/_components/ui/Tabs.tsx",
    variants: [
      {
        label: "A list's houses, Lords chosen",
        render: () => (
          <StaffPage as="div">
            <Tabs
              label="House"
              current="lords"
              tabs={[
                { key: "", label: "All houses", href: "#" },
                { key: "commons", label: "House of Commons", href: "#" },
                { key: "lords", label: "House of Lords", href: "#" },
                { key: "senedd", label: "Senedd", href: "#" },
              ]}
            />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ButtonTabs",
    file: "app/(staff)/staff/_components/ui/Tabs.tsx",
    variants: [
      {
        label: "A choice in the page, Rolling chosen to start with",
        render: () => (
          <StaffPage as="div">
            <ButtonTabsExample />
          </StaffPage>
        ),
      },
    ],
  },
];
