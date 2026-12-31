// TextBubble in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff broadcasts group (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-broadcasts.tsx).
import { TEXT_PROVIDERS } from "@/lib/providers";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import { exampleLinkCard, examplePictureId, examplePlace, exampleWhatsAppWords } from "./BroadcastWriter.examples";
import TextBubble, { ChatBubble, ChatWall, LinkedText, MessageWords, TextMessage, TextWords } from "./TextBubble";

/** Two reply buttons, and a link button. */
const replies = [{ text: "I'm coming" }, { text: "Can't make it" }];
const signUp = [{ text: "Sign up", url: "https://pauseai.uk/march" }];

export const textBubbleGallery: Example[] = [
  {
    name: "TextBubble",
    file: "app/(staff)/staff/_components/broadcasts/TextBubble.tsx",
    variants: [
      {
        label: "A text with its footer, folded at five lines",
        render: () => (
          <TextBubble words={exampleWhatsAppWords} footer={TEXT_PROVIDERS.whatsapp.stopLine} time="07:18" />
        ),
      },
      {
        label: "With no header, the whole card for its link, and its link button",
        render: () => (
          <TextBubble
            words={exampleWhatsAppWords}
            card={exampleLinkCard}
            buttons={signUp}
            footer={TEXT_PROVIDERS.whatsapp.stopLine}
            time="07:18"
          />
        ),
      },
      {
        label: "With a picture, its link's small card under it",
        render: () => (
          <TextBubble
            words={exampleWhatsAppWords}
            picture={examplePictureId}
            card={exampleLinkCard}
            buttons={signUp}
            footer={TEXT_PROVIDERS.whatsapp.stopLine}
            time="07:18"
          />
        ),
      },
      {
        label: "With a map, which has no card, and reply buttons",
        render: () => (
          <TextBubble
            words={exampleWhatsAppWords}
            place={examplePlace}
            card={exampleLinkCard}
            buttons={replies}
            footer={TEXT_PROVIDERS.whatsapp.stopLine}
            time="07:18"
          />
        ),
      },
    ],
  },
  {
    name: "TextMessage",
    file: "app/(staff)/staff/_components/broadcasts/TextBubble.tsx",
    variants: [
      {
        label: "A text as it went, in a bubble of our own, with its picture, card and buttons",
        render: () => (
          <ChatWall>
            <ChatBubble who="PauseAI UK" when="07:18" ours receipt={{ kind: "read" }} buttons={[...replies, ...signUp]}>
              <TextMessage
                words={exampleWhatsAppWords}
                picture={examplePictureId}
                card={exampleLinkCard}
                footer={TEXT_PROVIDERS.whatsapp.stopLine}
              />
            </ChatBubble>
          </ChatWall>
        ),
      },
    ],
  },
  {
    name: "TextWords",
    file: "app/(staff)/staff/_components/broadcasts/TextBubble.tsx",
    variants: [
      {
        label: "A text's words as WhatsApp shows them, in a bubble of our own",
        render: () => (
          <ChatWall>
            <ChatBubble who="PauseAI UK" when="07:18" ours>
              <TextWords words={exampleWhatsAppWords} />
            </ChatBubble>
          </ChatWall>
        ),
      },
    ],
  },
  {
    name: "LinkedText",
    file: "app/(staff)/staff/_components/broadcasts/TextBubble.tsx",
    variants: [
      {
        label: "A text's words, each web address a link",
        render: () => <LinkedText text="Sign up at https://pauseai.uk/join, or www.example.org." />,
      },
    ],
  },
  {
    name: "MessageWords",
    file: "app/(staff)/staff/_components/broadcasts/TextBubble.tsx",
    variants: [
      {
        label: "A WhatsApp message's words; a photo, said over its caption; and one with no words",
        render: () => (
          <ChatWall>
            <ChatBubble when="07:52">
              <MessageWords kind={null} body="Is there step-free access? See https://pauseai.uk/march" />
            </ChatBubble>
            <ChatBubble when="07:53">
              <MessageWords kind="image" body="The banner" />
            </ChatBubble>
            <ChatBubble when="07:54">
              <MessageWords kind={null} body={null} />
            </ChatBubble>
          </ChatWall>
        ),
      },
    ],
  },
  {
    name: "ChatWall",
    file: "app/(staff)/staff/_components/broadcasts/TextBubble.tsx",
    variants: [
      {
        label: "A conversation",
        render: () => (
          <ChatWall>
            <ChatBubble who="Jane" when="07:52">
              Can I bring my dog?
            </ChatBubble>
            <ChatBubble who="Jo" when="08:10" ours>
              Yes.
            </ChatBubble>
          </ChatWall>
        ),
      },
    ],
  },
  {
    name: "ChatBubble",
    file: "app/(staff)/staff/_components/broadcasts/TextBubble.tsx",
    variants: [
      {
        label: "Theirs",
        render: () => (
          <ChatBubble who="Jane" when="07:52">
            Can I bring my dog?
          </ChatBubble>
        ),
      },
      {
        label: "Ours, sent, delivered and read, ticked as WhatsApp shows them",
        render: () => (
          <ChatWall>
            <ChatBubble who="PauseAI UK" when="08:10" ours receipt={{ kind: "sent" }}>
              Yes.
            </ChatBubble>
            <ChatBubble who="PauseAI UK" when="08:11" ours receipt={{ kind: "delivered" }}>
              Bring water for it.
            </ChatBubble>
            <ChatBubble who="PauseAI UK" when="08:12" ours receipt={{ kind: "read" }}>
              See you there!
            </ChatBubble>
          </ChatWall>
        ),
      },
      {
        label: "Ours, which WhatsApp couldn't deliver",
        render: () => (
          <ChatWall>
            <ChatBubble who="PauseAI UK" when="08:10" ours receipt={{ kind: "failed", why: "Message undeliverable" }}>
              Yes.
            </ChatBubble>
          </ChatWall>
        ),
      },
    ],
  },
];
