// SupportersTable in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff supporters group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-supporters.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { supportersSearch } from "@/lib/supporters/list-search";
import StaffPage from "../ui/StaffPage";
import SupportersTable from "./SupportersTable";
import { exampleSupporterRows } from "./SupportersTable.examples";

export const supportersTableGallery: Example[] = [
  {
    name: "SupportersTable",
    file: "app/(staff)/staff/_components/supporters/SupportersTable.tsx",
    variants: [
      {
        label: "Three supporters, one page of three",
        render: () => (
          <StaffPage as="div">
            <SupportersTable
              organisation={DEFAULT_ORGANISATION}
              search={supportersSearch({ page: "2" })}
              page={{
                supporters: exampleSupporterRows,
                total: 120,
                pages: 3,
              }}
            />
          </StaffPage>
        ),
      },
      {
        label: "Nobody found",
        render: () => (
          <StaffPage as="div">
            <SupportersTable
              organisation={DEFAULT_ORGANISATION}
              search={supportersSearch({})}
              page={{ supporters: [], total: 0, pages: 1 }}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
