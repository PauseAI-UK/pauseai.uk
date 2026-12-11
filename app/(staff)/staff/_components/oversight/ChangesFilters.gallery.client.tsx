"use client";

// ChangesFilters's examples, whose saved filters are logged (ChangesFilters.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import { changesSearch } from "@/lib/oversight/list-search";
import ChangesFilters from "./ChangesFilters";
import StaffPage from "../ui/StaffPage";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import { loggedActions } from "../ui/SavedFilters.gallery.client";

/** The audit log's filters: several of who chosen, one of what left out, and how recent. */
export function ChangesFiltersExample() {
  return (
    <Logged>
      {(log) => (
        <StaffPage as="div">
          <ChangesFilters
            organisation={DEFAULT_ORGANISATION}
            search={changesSearch({ actor: ["jo@pauseai.uk", "sync"], action: "!add note", when: "30" })}
            choices={{ actors: ["jo@pauseai.uk", "sync"], actions: ["add note", "edit event"] }}
            actions={loggedActions(log)}
          />
        </StaffPage>
      )}
    </Logged>
  );
}
