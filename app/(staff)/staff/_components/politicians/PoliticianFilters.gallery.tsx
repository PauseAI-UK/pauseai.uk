// PoliticianFilters in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff politicians group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-politicians.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import PoliticianFilters from "./PoliticianFilters";
import { emptyPoliticiansSearch } from "./PoliticianTable.examples";
import { exampleAsks } from "../asks/AsksList.examples";

/** The parties a filter of politicians picks from. */
const parties = ["Conservative", "Green", "Labour", "Liberal Democrat"];

export const politicianFiltersGallery: Example[] = [
  {
    name: "PoliticianFilters",
    file: "app/(staff)/staff/_components/politicians/PoliticianFilters.tsx",
    variants: [
      {
        label: "Empty, filled in, and an ask with no answer chosen",
        render: () => (
          <StaffPage as="div">
            <PoliticianFilters
              organisation={DEFAULT_ORGANISATION}
              search={emptyPoliticiansSearch}
              asks={exampleAsks}
              parties={parties}
            />
            <PoliticianFilters
              organisation={DEFAULT_ORGANISATION}
              search={{
                ...emptyPoliticiansSearch,
                q: "example",
                house: "lords",
                status: "in_office",
                party: ["Labour", "Green"],
                flag: ["important"],
                nation: ["wales"],
                email: ["blocked"],
                ask: ["edinburgh-conference-2026", "frontier-ai-letter"],
                answer: [
                  "edinburgh-conference-2026.invited",
                  "edinburgh-conference-2026.declined",
                  "!frontier-ai-letter.signed",
                ],
              }}
              asks={exampleAsks}
              parties={parties}
            />
            <PoliticianFilters
              organisation={DEFAULT_ORGANISATION}
              search={{ ...emptyPoliticiansSearch, ask: ["edinburgh-conference-2026"] }}
              asks={exampleAsks}
              parties={parties}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
