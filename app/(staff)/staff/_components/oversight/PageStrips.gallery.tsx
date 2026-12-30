// PageStrips in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff letters group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-letters.tsx).
// It loads the viewer's strips as the page runs, so its example is what it draws, the example strips, where the frame puts them.
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { NotificationStripsExample } from "../notifications/NotificationStrips.gallery.client";
import Page from "../ui/Page";
import PageHead from "../ui/PageHead";
import StaffPage from "../ui/StaffPage";

export const pageStripsGallery: Example[] = [
  {
    name: "PageStrips",
    file: "app/(staff)/staff/_components/oversight/PageStrips.tsx",
    variants: [
      {
        label: "Under a page's head, before the rest of it, as the frame (Page) puts them",
        render: () => (
          <StaffPage as="div">
            <Page
              kind="month-list"
              head={<PageHead intro="Letters to politicians, sent together">Mailings</PageHead>}
              strips={<NotificationStripsExample />}
            >
              <p>The page&rsquo;s list</p>
            </Page>
          </StaffPage>
        ),
      },
    ],
  },
];
