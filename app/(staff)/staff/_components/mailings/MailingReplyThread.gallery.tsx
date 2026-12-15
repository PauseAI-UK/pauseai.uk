// MailingReplyThread in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff mailings group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-mailings-events.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import StaffPage from "../ui/StaffPage";
import { ReplyDealt } from "./MailingReplyThread";
import { MailingReplyThreadExample } from "./MailingReplyThread.gallery.client";
import { exampleThread } from "../letters/LetterThread.examples";

export const mailingReplyThreadGallery: Example[] = [
  {
    name: "MailingReplyThread",
    file: "app/(staff)/staff/_components/mailings/MailingReplyThread.tsx",
    variants: [
      {
        label: "A reply waiting, which the staff member can answer from its mailbox: Reply and Nothing to do",
        render: () => (
          <StaffPage as="div">
            <MailingReplyThreadExample />
          </StaffPage>
        ),
      },
      {
        label: "A reply waiting that came to another staff member's mailbox: only they can reply, and Nothing to do",
        render: () => (
          <StaffPage as="div">
            <MailingReplyThreadExample canAnswer={false} />
          </StaffPage>
        ),
      },
      {
        label: "A reply waiting whose answer may not have gone: where to check before answering again",
        render: () => (
          <StaffPage as="div">
            <MailingReplyThreadExample unsure />
          </StaffPage>
        ),
      },
      {
        label: "None waiting, our answer last: Follow up, which answers their latest reply",
        render: () => (
          <StaffPage as="div">
            <MailingReplyThreadExample answered />
          </StaffPage>
        ),
      },
      {
        label:
          "None waiting: our answer sent from the page, and a reply marked as needing nothing, each saying by whom; Reply under it, as it's last",
        render: () => (
          <StaffPage as="div">
            <MailingReplyThreadExample dealt />
          </StaffPage>
        ),
      },
    ],
  },
  {
    name: "ReplyDealt",
    file: "app/(staff)/staff/_components/mailings/MailingReplyThread.tsx",
    variants: [
      {
        label: "Who sent our answer from the page, and who said a reply needed nothing",
        render: () => (
          <StaffPage as="div">
            <ReplyDealt message={{ ...exampleThread.messages[0]!, sentBy: "jo@pauseai.uk" }} />
            <ReplyDealt
              message={{
                ...exampleThread.messages[0]!,
                dealtBy: "sam@pauseai.uk",
                dealtAt: new Date("2026-10-11T10:00:00Z"),
              }}
            />
          </StaffPage>
        ),
      },
    ],
  },
];
