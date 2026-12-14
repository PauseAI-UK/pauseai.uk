// SignupUploadResult in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff supporters group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-supporters.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { exampleSignupUpload, exampleSignupUploadPeople, exampleWhatsappUpload } from "./SignupUpload.examples";
import SignupUploadResult, { SignupUploadHead, SignupUploadsList } from "./SignupUploadResult";

export const signupUploadResultGallery: Example[] = [
  {
    name: "SignupUploadResult",
    file: "app/(staff)/staff/_components/supporters/SignupUploadResult.tsx",
    variants: [
      {
        label: "With what Luma said of each",
        render: () => <SignupUploadResult organisation={DEFAULT_ORGANISATION} upload={exampleSignupUploadPeople} />,
      },
      {
        label: "Just imported, while the Luma import it started reads the event's guests",
        render: () => (
          <SignupUploadResult
            organisation={DEFAULT_ORGANISATION}
            upload={{ ...exampleSignupUploadPeople, lumaReading: true }}
          />
        ),
      },
      {
        label: "A WhatsApp group: names and numbers, one with no profile name",
        render: () => <SignupUploadResult organisation={DEFAULT_ORGANISATION} upload={exampleWhatsappUpload} />,
      },
      {
        label: "Everyone since erased, with no event or note",
        render: () => (
          <SignupUploadResult
            organisation={DEFAULT_ORGANISATION}
            upload={{ ...exampleSignupUpload, eventName: null, note: null, people: [], lumaReading: false }}
          />
        ),
      },
    ],
  },
  {
    name: "SignupUploadHead",
    file: "app/(staff)/staff/_components/supporters/SignupUploadResult.tsx",
    variants: [
      {
        label: "An upload's file, and under it what came of it, with its event and where it was collected",
        render: () => (
          <StaffPage as="div">
            <SignupUploadHead organisation={DEFAULT_ORGANISATION} upload={exampleSignupUpload} />
          </StaffPage>
        ),
      },
      {
        label: "With no event or note",
        render: () => (
          <StaffPage as="div">
            <SignupUploadHead
              organisation={DEFAULT_ORGANISATION}
              upload={{ ...exampleSignupUpload, eventName: null, note: null }}
            />
          </StaffPage>
        ),
      },
      {
        label: "A local WhatsApp group, with a member's town",
        render: () => (
          <StaffPage as="div">
            <SignupUploadHead organisation={DEFAULT_ORGANISATION} upload={exampleWhatsappUpload} />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "SignupUploadsList",
    file: "app/(staff)/staff/_components/supporters/SignupUploadResult.tsx",
    variants: [
      {
        label: "This year's and last year's, by the date on the forms",
        render: () => (
          <SignupUploadsList
            organisation={DEFAULT_ORGANISATION}
            now="2026-11-07T12:00:00Z"
            uploads={[
              exampleWhatsappUpload,
              exampleSignupUpload,
              { ...exampleSignupUpload, id: 3, signedOn: "2025-06-14", note: null, eventName: null, heldBack: 0 },
            ]}
          />
        ),
      },
      {
        label: "None yet",
        render: () => <SignupUploadsList organisation={DEFAULT_ORGANISATION} now="2026-11-07T12:00:00Z" uploads={[]} />,
      },
    ],
  },
];
