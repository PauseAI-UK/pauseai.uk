"use client";

// DraftWriter's examples, which log what is chosen (DraftWriter.gallery.tsx).
import { unstable_isUnrecognizedActionError } from "next/navigation";
import { DraftTitle, DueSection, ProblemList, ScheduleButton } from "./DraftWriter";
import Numbered from "@/components/ui/Numbered";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";

/** A draft's save with nothing to save: all saved. */
const saved = async () => true;

/** A draft's title, with whether it's saved, and a numbered section's title. */
export function DraftTitleExample() {
  return (
    <>
      <DraftTitle title="Events near you this month" saveState="saved" />
      <h2>
        <Numbered n={1}>To</Numbered>
      </h2>
    </>
  );
}

/** Scheduling, refused, as the server says when something stops it. */
const refused = async () => ({ ok: false });

/** A draft's foot: Schedule, enabled and refused, what stops it, and when it goes, its choice logged. */
export function DraftFootExample() {
  return (
    <Logged>
      {(log) => (
        <>
          <DueSection dueAt={null} onChange={log("dueAt")} />
          <ScheduleButton
            label="Schedule 412 emails"
            disabled={false}
            saveNow={saved}
            schedule={refused}
            stale={unstable_isUnrecognizedActionError}
          />
          <ScheduleButton
            label="Schedule 412 emails"
            disabled
            saveNow={saved}
            schedule={refused}
            stale={unstable_isUnrecognizedActionError}
          />
          <ProblemList problems={["Fill in the subject.", "Choose what time it will be sent."]} />
          <ProblemList problems={[]} />
        </>
      )}
    </Logged>
  );
}
