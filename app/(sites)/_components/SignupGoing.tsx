"use client";

import type { ReactNode } from "react";
import { marchPlacesCopy } from "@/lib/content/march-places";
import { m } from "./classes";
import { useSignups } from "./MarchSignups";

/**
 * Under the hero's buttons, how many have registered, in every city
 * together, from the MarchSignups around it, after `faces`: some of those going. Nothing when Luma can't say.
 */
export default function SignupGoing({ children: faces }: { children?: ReactNode }) {
  const signups = useSignups();
  if (signups === null) return null;
  const { going } = marchPlacesCopy;
  return (
    <div className={m("hero-going")}>
      {faces}
      <p>
        {going.before} <strong>{signups.toLocaleString("en-GB")}+</strong> {going.after}
      </p>
    </div>
  );
}
