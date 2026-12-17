// SignupUploadHelp in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff supporters group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-supporters.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { SignupColumnNames } from "./SignupUploadHelp";
import { SignupUploadHelpExample } from "./SignupUploadHelp.gallery.client";

export const signupUploadHelpGallery: Example[] = [
  {
    name: "SignupUploadHelp",
    file: "app/(staff)/staff/_components/supporters/SignupUploadHelp.tsx",
    variants: [
      {
        label: "What the file needs, and the button that opens every name",
        render: () => <SignupUploadHelpExample />,
      },
      {
        label: "A bulk upload at Safe AI Alliance US, naming the columns it takes as the US does",
        render: () => <SignupUploadHelpExample kind="bulk" alliance />,
      },
    ],
  },
  {
    name: "SignupColumnNames",
    file: "app/(staff)/staff/_components/supporters/SignupUploadHelp.tsx",
    variants: [
      {
        label: "Every column name, and its values",
        render: () => <SignupColumnNames organisation={PAUSEAI_UK_ORGANISATION} />,
      },
      {
        label: "With a column for the state, in a country that finds a town with one",
        render: () => <SignupColumnNames organisation={ALLIANCE_ORGANISATION} />,
      },
    ],
  },
];
