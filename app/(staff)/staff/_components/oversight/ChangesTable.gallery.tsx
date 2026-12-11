// ChangesTable in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { changesSearch } from "@/lib/oversight/list-search";
import ChangesTable from "./ChangesTable";
import { exampleChanges } from "./ChangesTable.examples";
import StaffPage from "../ui/StaffPage";

export const changesTableGallery: Example[] = [
  {
    name: "ChangesTable",
    file: "app/(staff)/staff/_components/oversight/ChangesTable.tsx",
    variants: [
      {
        label: "One of each kind of entry, in words, and one of a kind it doesn't know",
        render: () => (
          <StaffPage as="div">
            <ChangesTable
              organisation={DEFAULT_ORGANISATION}
              search={changesSearch({})}
              log={{ changes: exampleChanges, total: exampleChanges.length, pages: 1, pageSize: 100 }}
              page={1}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
