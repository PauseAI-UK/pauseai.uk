"use client";

import { createContext, useContext, type ReactNode } from "react";
import { DEFAULT_ORGANISATION, type Organisation } from "@/lib/organisations";

// Which organisation's pages these are (lib/organisations.ts), for the
// components that run in the browser: its name, its address, its time zone
// and how its country writes a date. The staff pages' layout says which,
// from the address the request was made to. A component drawn outside one,
// such as an example in the component gallery, is PauseAI UK's.

const OrganisationContext = createContext<Organisation>(DEFAULT_ORGANISATION);

/** Says the pages inside it are `organisation`'s. */
export function OrganisationProvider({ organisation, children }: { organisation: Organisation; children: ReactNode }) {
  return <OrganisationContext value={organisation}>{children}</OrganisationContext>;
}

/** The organisation whose page this component is on. */
export function useOrganisation(): Organisation {
  return useContext(OrganisationContext);
}
