"use client";

// PoliticianDetails's example that logs its saves (PoliticianDetails.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { exampleBlock } from "../oversight/BlocksTable.examples";
import { exampleLetter } from "../letters/LettersTable.examples";
import { exampleNotes, exampleNotesAt, exampleNoteWriter } from "../notes/Notes.examples";
import { Logged, loggedDone } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import PoliticianDetails from "./PoliticianDetails";
import { exampleAliases, examplePolitician, examplePoliticianHistory } from "./PoliticianTable.examples";
import { exampleAsks } from "../asks/AsksList.examples";

/**
 * A politician's page for a signer the policy team added, its saves logged;
 * or one of Airtable's MPs, not editable here, whose address may be blocked.
 */
export function PoliticianDetailsExample({
  fromAirtable = false,
  blocked = false,
  aliases = false,
}: {
  fromAirtable?: boolean;
  blocked?: boolean;
  /** Whether their aliases are at the foot of the page, open. */
  aliases?: boolean;
}) {
  return (
    <Logged>
      {(log) => (
        <PoliticianDetails
          organisation={DEFAULT_ORGANISATION}
          politician={
            fromAirtable ? { ...examplePolitician, emailBlocked: blocked } : { ...examplePolitician, airtableId: null }
          }
          asks={exampleAsks}
          setStatus={loggedDone(log, "setStatus")}
          block={blocked ? { ...exampleBlock, address: examplePolitician.email! } : undefined}
          letters={[
            {
              id: exampleLetter.id,
              campaign: exampleLetter.campaign,
              campaignTitle: exampleLetter.campaignTitle,
              status: exampleLetter.status,
              createdAt: exampleLetter.createdAt,
              repliedAt: exampleLetter.repliedAt,
            },
          ]}
          history={examplePoliticianHistory}
          unblock={loggedDone(log, "unblock")}
          aliases={aliases ? exampleAliases : undefined}
          aliasesOpen={aliases}
          aliasActions={{ add: loggedDone(log, "addAlias"), remove: loggedDone(log, "removeAlias") }}
          setMark={loggedDone(log, "setMark")}
          editDetails={loggedDone(log, "editDetails")}
          notes={
            fromAirtable
              ? undefined
              : {
                  notes: exampleNotes,
                  reader: exampleNoteWriter,
                  at: exampleNotesAt,
                  add: loggedDone(log, "addNote"),
                  edit: loggedDone(log, "editNote"),
                  remove: loggedDone(log, "deleteNote"),
                  organisation: DEFAULT_ORGANISATION,
                }
          }
        />
      )}
    </Logged>
  );
}
