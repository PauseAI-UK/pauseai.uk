"use client";

// The WhatsApp waiting room's page, its buttons logged (WaitingRoom.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { Logged } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import type { WaitingState } from "@/lib/broadcasts/waiting-room";
import type { CommunityLink, WaitingPerson } from "@/lib/broadcasts/waiting-room.server";
import CommunityLinkForm from "./CommunityLinkForm";
import WaitingRoom, { CommunityLinkButton } from "./WaitingRoom";
import MessageFromOwnWhatsApp from "./MessageFromOwnWhatsApp";
import { exampleCounts, exampleLink } from "./WaitingRoom.examples";

/** The page on tab `state`, showing `people`, with the community's link or none. */
export function WaitingRoomExample({
  state,
  people,
  link,
}: {
  state: WaitingState;
  people: WaitingPerson[];
  link?: CommunityLink;
}) {
  return (
    <Logged>
      {(log) => (
        <>
          <CommunityLinkButton
            organisation={DEFAULT_ORGANISATION}
            link={link}
            setLink={(form) => (log("setLink")(form), Promise.resolve({ ok: true }))}
          />
          <WaitingRoom
            organisation={DEFAULT_ORGANISATION}
            viewer="jo@pauseai.uk"
            state={state}
            people={people}
            link={link}
            counts={exampleCounts}
            actions={{
              letIn: (form) => (log("letIn")(form), Promise.resolve({ ok: true })),
              messaged: (form) => (log("messaged")(form), Promise.resolve({ ok: true })),
              dismiss: (form) => (log("dismiss")(form), Promise.resolve({ ok: true })),
              setLink: (form) => (log("setLink")(form), Promise.resolve({ ok: true })),
              answer: (id, draftId, body) => (log("answer")(id, draftId, body), Promise.resolve({ ok: true })),
              nothing: (form) => (log("nothing")(form), Promise.resolve({ ok: true })),
            }}
          />
        </>
      )}
    </Logged>
  );
}

/** The page's button for the community's link, with `link` or none, its form logged. */
export function CommunityLinkButtonExample({ link }: { link?: CommunityLink }) {
  return (
    <Logged>
      {(log) => (
        <CommunityLinkButton
          organisation={DEFAULT_ORGANISATION}
          link={link}
          setLink={(form) => (log("setLink")(form), Promise.resolve({ ok: true }))}
        />
      )}
    </Logged>
  );
}

/** The button to message `person` from the viewer's own WhatsApp, its form logged. */
export function MessageFromOwnWhatsAppExample({ person }: { person: WaitingPerson }) {
  return (
    <Logged>
      {(log) => (
        <MessageFromOwnWhatsApp
          person={person}
          link={exampleLink}
          messaged={(form) => (log("messaged")(form), Promise.resolve({ ok: true }))}
        />
      )}
    </Logged>
  );
}

/** The form for a new community link, on its own, logged. */
export function CommunityLinkFormExample() {
  return (
    <Logged>
      {(log) => <CommunityLinkForm setLink={(form) => (log("setLink")(form), Promise.resolve({ ok: true }))} />}
    </Logged>
  );
}
