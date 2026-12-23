"use client";

import { startingOn } from "@/lib/events/freeze-signups";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import SignupWhere from "../../_components/SignupWhere";
import { useFreezeChoice } from "./FreezeChoice";

/**
 * The hero's choice of where to march (SignupWhere) on March to Freeze AI's
 * page: one signed up for on this page is chosen on its form too, as the
 * page goes down to it (FreezeChoice).
 */
export default function FreezeWhere() {
  const [, choose] = useFreezeChoice();
  return <SignupWhere here={ALLIANCE_ORGANISATION} onChoose={(id) => choose(startingOn(id))} />;
}
