"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { startingOn, type FreezeChosen } from "@/lib/events/freeze-signups";
import type { PageCity } from "@/lib/events/march-places";

type Choice = {
  /** The city whose march the page is for. */
  own: PageCity;
  chosen: FreezeChosen;
  choose: (next: FreezeChosen) => void;
};

const ChoiceContext = createContext<Choice | null>(null);

/**
 * The choice of where to march, how to make it, and whose page it's on,
 * from the FreezeChoice around whatever asks: the hero's buttons and the
 * form's lozenges are the one choice, so one made in the hero is made on
 * the form.
 */
export function useFreezeChoice(): Choice {
  // Everything that asks is drawn inside one, by the march's page.
  return useContext(ChoiceContext)!;
}

/**
 * Where someone will march, for everything in it: the hero and the form of
 * the page of the march in `own`, which it starts on.
 */
export default function FreezeChoice({ own, children }: { own: PageCity; children: ReactNode }) {
  const [chosen, choose] = useState(() => startingOn(own, own));
  return <ChoiceContext value={{ own, chosen, choose }}>{children}</ChoiceContext>;
}
