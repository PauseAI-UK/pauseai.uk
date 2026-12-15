"use client";

import { createContext, useCallback, useContext, type ReactNode } from "react";
import { routeBeside } from "./route-beside";
import { fetchMarchSignups, useMarchSignups } from "./signups";

const SignupsContext = createContext<number | null>(null);

/** How many have registered, from the MarchSignups around it: null outside one, or when Luma can't say. */
export function useSignups(): number | null {
  return useContext(SignupsContext);
}

/**
 * The march's count for everything in it, so the hero and the form show the
 * same one: `signups`, the count the page was rendered with, kept up to date
 * while the page is open (useMarchSignups) by `load`, if a test gives one,
 * else from the route `beside` the page (routeBeside()), if given, else from
 * the UK march's app/api/march/signups.
 */
export default function MarchSignups({
  signups,
  load,
  beside,
  children,
}: {
  signups: number | null;
  load?: () => Promise<number | null>;
  beside?: string;
  children: ReactNode;
}) {
  const fromBeside = useCallback(() => fetchMarchSignups(routeBeside(window.location.pathname, beside!)), [beside]);
  const count = useMarchSignups(signups, load ?? (beside ? fromBeside : undefined));
  return <SignupsContext value={count}>{children}</SignupsContext>;
}
