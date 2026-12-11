// SignupUploadForm in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff supporters group
// (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-supporters.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import { SignupUploadFormExample } from "./SignupUploadForm.gallery.client";

export const signupUploadFormGallery: Example[] = [
  {
    name: "SignupUploadForm",
    file: "app/(staff)/staff/_components/supporters/SignupUploadForm.tsx",
    variants: [{ label: "Before anything's picked: where they signed up", render: () => <SignupUploadFormExample /> }],
  },
];
