"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { FREEZE_LOZENGES, startsIn } from "@/lib/events/freeze-signups";

/** Where someone will march, as the page has it chosen: which of the form's lozenges, by its place, and in which country, by its code. */
export type FreezeChosen = { lozenge: number; country: string };

type Choice = [chosen: FreezeChosen, choose: (next: FreezeChosen) => void];

const ChoiceContext = createContext<Choice | null>(null);

/**
 * The choice of where to march, and how to make it, from the FreezeChoice
 * around whatever asks: the hero's lozenges and the form's are the one
 * choice, so one made in the hero is made on the form.
 */
export function useFreezeChoice(): Choice {
  // Everything that asks is drawn inside one, by the march's page.
  return useContext(ChoiceContext)!;
}

/**
 * Where someone will march, for everything in it: the March to Freeze AI's
 * page's hero and its form (FREEZE_LOZENGES). It starts on the first
 * lozenge, in the country that starts in.
 */
export default function FreezeChoice({ children }: { children: ReactNode }) {
  const choice = useState<FreezeChosen>({ lozenge: 0, country: startsIn(FREEZE_LOZENGES[0]) });
  return <ChoiceContext value={choice}>{children}</ChoiceContext>;
}
