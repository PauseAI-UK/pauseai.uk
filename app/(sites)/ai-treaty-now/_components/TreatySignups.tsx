"use client";

import type { ReactNode } from "react";
import MarchSignups from "../../_components/MarchSignups";
import { fetchMarchSignups } from "../../_components/signups";
import { routeBeside } from "./route-beside";

/** How many are going to the March for an AI Treaty, from the route beside the page it's on (routeBeside()). */
const loadTreatySignups = () => fetchMarchSignups(routeBeside(window.location.pathname, "signups"));

/** The March for an AI Treaty's count for everything in it, from `signups`, kept up to date while the page is open. */
export default function TreatySignups({ signups, children }: { signups: number | null; children: ReactNode }) {
  return (
    <MarchSignups signups={signups} load={loadTreatySignups}>
      {children}
    </MarchSignups>
  );
}
