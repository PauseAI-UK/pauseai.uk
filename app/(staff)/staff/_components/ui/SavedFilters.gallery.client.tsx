"use client";

// SavedFilters' examples that keep state or log what's pressed (SavedFilters.gallery.tsx).
import { staffHref } from "@/lib/staff-links";
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import FilterBar from "./FilterBar";
import { Logged, loggedDone, type Log } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/wiring";
import StaffPage from "./StaffPage";
import { savedFiltersProps, type SavedFilterActions } from "./SavedFilters";

/** The saved filters' actions, each logging what its form sends and answering that it's done. */
export function loggedActions(log: Log): SavedFilterActions {
  return {
    save: loggedDone(log, "save"),
    update: loggedDone(log, "update"),
    rename: loggedDone(log, "rename"),
    remove: loggedDone(log, "remove"),
  };
}

const SAVED_ROWS = [
  {
    id: 1,
    name: "A very long saved filter name that goes on past where the chip stops",
    params: { party: "Labour" },
    createdBy: "jane.smith@example.com",
    createdAt: new Date("2026-10-28T10:00:00Z"),
    changedAt: new Date("2026-10-28T10:00:00Z"),
  },
];

const SAVED_STATES = {
  none: { values: {}, loaded: undefined },
  unsaved: { values: { party: "Labour" }, loaded: undefined },
  loaded: { values: { party: "Labour", saved: "1" }, loaded: { edited: false, gone: [] } },
  edited: { values: { party: "Green", saved: "1" }, loaded: { edited: true, gone: [] } },
  gone: { values: { party: "Labour", saved: "1" }, loaded: { edited: false, gone: ["party=Reform Group"] } },
};

/** A filter bar with saved filters, in one of its states. */
export function SavedFilterExample({ state }: { state: keyof typeof SAVED_STATES }) {
  const { values, loaded } = SAVED_STATES[state];
  return (
    <Logged>
      {(log) => (
        <StaffPage as="div">
          <FilterBar
            path="#"
            values={values}
            search={{ name: "q", label: "Name" }}
            filters={[
              {
                name: "party",
                label: "Party",
                repeat: true,
                options: ["Labour", "Green"].map((party) => ({ value: party, label: party })),
              },
            ]}
            saved={savedFiltersProps({
              list: "politicians",
              state: {
                rows: SAVED_ROWS,
                params: values,
                loaded: loaded && { ...SAVED_ROWS[0], ...loaded },
              },
              values,
              path: staffHref.politicians,
              name: "Party: Labour",
              summary: (params) => [`Party ${[params.party].flat().join(", ")}`],
              actions: loggedActions(log),
              organisation: DEFAULT_ORGANISATION,
            })}
          />
        </StaffPage>
      )}
    </Logged>
  );
}

/** The same, with part of the filter gone, which the bar says under itself. */
export function SavedFilterGoneExample() {
  return <SavedFilterExample state="gone" />;
}
