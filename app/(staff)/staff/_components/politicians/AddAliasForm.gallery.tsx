// AddAliasForm in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff politicians group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-politicians.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { AddAliasFormExample } from "./AddAliasForm.gallery.client";

export const addAliasFormGallery: Example[] = [
  {
    name: "AddAliasForm",
    file: "app/(staff)/staff/_components/politicians/AddAliasForm.tsx",
    variants: [
      {
        label: "Added: its earlier emails are found soon",
        render: () => <AddAliasFormExample result={{ ok: true }} />,
      },
      {
        label: "Not an email address",
        render: () => <AddAliasFormExample result={{ ok: false, reason: "invalid" }} />,
      },
      {
        label: "An address they have already",
        render: () => <AddAliasFormExample result={{ ok: false, reason: "exists" }} />,
      },
      {
        label: "The Lords' shared inbox",
        render: () => <AddAliasFormExample result={{ ok: false, reason: "shared" }} />,
      },
    ],
  },
];
