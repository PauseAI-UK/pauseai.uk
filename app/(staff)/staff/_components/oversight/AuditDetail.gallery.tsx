// AuditDetail in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff admin and accounts group (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-admin.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import AuditDetail from "./AuditDetail";
import { exampleChanges } from "./ChangesTable.examples";
import StaffPage from "../ui/StaffPage";

export const auditDetailGallery: Example[] = [
  {
    name: "AuditDetail",
    file: "app/(staff)/staff/_components/oversight/AuditDetail.tsx",
    variants: [
      {
        label: "An MP's status set, in words, linked to their page and the campaign's",
        render: () => (
          <StaffPage as="div">
            <AuditDetail organisation={DEFAULT_ORGANISATION} change={exampleChanges[0]} />
          </StaffPage>
        ),
      },
    ],
  },
];
