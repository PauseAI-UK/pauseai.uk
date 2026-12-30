// WatcherList in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff letters group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-letters.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import WatcherList from "./WatcherList";
import { notificationsCopy } from "./copy";

export const watcherListGallery: Example[] = [
  {
    name: "WatcherList",
    file: "app/(staff)/staff/_components/notifications/WatcherList.tsx",
    variants: [
      {
        label: "Two watching, each with why, and someone's own Gmail; then nobody",
        render: () => (
          <StaffPage as="div">
            <WatcherList
              watchers={[
                { email: "jo@pauseai.uk", why: "created" },
                { email: "sam@pauseai.uk", why: "scheduled" },
                { email: "ali@pauseai.uk", why: null },
              ]}
              heading={notificationsCopy.watching.heading}
              none={notificationsCopy.strips.whose.anyone}
            />
            <WatcherList
              watchers={[]}
              heading={notificationsCopy.watching.heading}
              none={notificationsCopy.strips.whose.anyone}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
