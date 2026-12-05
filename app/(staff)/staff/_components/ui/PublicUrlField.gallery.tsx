// PublicUrlField in the component gallery (app/(tools)/gallery/), in the staff interface: its kit (app/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(tools)/gallery/_components/types";
import { PublicUrlFieldExample } from "./PublicUrlField.gallery.client";

export const publicUrlFieldGallery: Example[] = [
  {
    name: "PublicUrlField",
    file: "app/(staff)/staff/_components/ui/PublicUrlField.tsx",
    variants: [
      {
        label: "A new campaign's address, its start fixed",
        render: () => <PublicUrlFieldExample />,
      },
    ],
  },
];
