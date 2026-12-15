// CopyReply in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { MessageCopyViewExample } from "./MessageCopyView.gallery.client";

export const copyReplyGallery: Example[] = [
  {
    name: "Reply",
    file: "app/(staff)/staff/_components/broadcasts/CopyReply.tsx",
    variants: [
      {
        label: "Replies in a copy's thread: one to deal with, an automatic one, and one answered",
        render: () => <MessageCopyViewExample email replies />,
      },
      {
        label: "An email's answer left as sending, to check in the mailbox's Sent mail",
        render: () => <MessageCopyViewExample email replies unsure />,
      },
      {
        label: "A text's answer left as sending, to check in WhatsApp",
        render: () => <MessageCopyViewExample replies unsure />,
      },
    ],
  },
];
