"use client";

// ReplyActions' examples, which log what's pressed (ReplyActions.gallery.tsx, and OptOutForm's in supporters/).
import { Logged } from "@/app/(tools)/gallery/_components/wiring";
import ReplyActions, { NothingToDo } from "./ReplyActions";

/** What to record a reply as, under it: to an email, or to a text (`text`). */
export function ReplyActionsExample({ write = false, text = false }: { write?: boolean; text?: boolean }) {
  return (
    <Logged>
      {(log) => (
        <ReplyActions
          replyId={1}
          topics={["newsletter", "events"]}
          deal={(form) => {
            log("deal")(form);
            return Promise.resolve({ ok: true });
          }}
          text={text}
          write={write ? () => log("write")() : undefined}
        />
      )}
    </Logged>
  );
}

/** Nothing to do on its own, as the waiting room has it, logged. */
export function NothingToDoExample() {
  return (
    <Logged>
      {(log) => (
        <NothingToDo
          action={(form) => {
            log("nothing")(form);
            return Promise.resolve({ ok: true });
          }}
          fields={{ id: "6" }}
        />
      )}
    </Logged>
  );
}
