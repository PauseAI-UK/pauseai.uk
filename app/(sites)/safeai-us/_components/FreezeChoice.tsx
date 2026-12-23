"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { startingOn, type FreezeChosen } from "@/lib/events/freeze-signups";
import { WHERE_PARAM } from "@/lib/events/march-places";

type Choice = [chosen: FreezeChosen, choose: (next: FreezeChosen) => void];

const ChoiceContext = createContext<Choice | null>(null);

/**
 * The choice of where to march, and how to make it, from the FreezeChoice
 * around whatever asks: the hero's buttons and the form's lozenges are the
 * one choice, so one made in the hero is made on the form.
 */
export function useFreezeChoice(): Choice {
  // Everything that asks is drawn inside one, by the march's page.
  return useContext(ChoiceContext)!;
}

/** The place the page's address says to start on, as a link from the other site's page does: null when it says none. */
const linked = () => new URLSearchParams(window.location.search).get(WHERE_PARAM);

/** The address says it once, as the page opens. */
const never = () => () => {};

/**
 * Where someone will march, for everything in it: the March to Freeze AI's
 * page's hero and its form. It starts on the place the address says
 * (WHERE_PARAM), or else on the form's first lozenge (startingOn()). The
 * server, which builds the page ahead of time, draws the first.
 */
export default function FreezeChoice({ children }: { children: ReactNode }) {
  const start = useSyncExternalStore(never, linked, () => null);
  const [made, choose] = useState<FreezeChosen | null>(null);
  return <ChoiceContext value={[made ?? startingOn(start), choose]}>{children}</ChoiceContext>;
}
