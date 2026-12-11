"use client";

// The layout group's examples that hand a component a function, or read what only the browser's components can
// (layout.tsx).
import ErrorMain from "@/components/layout/ErrorMain";
import { useOrganisation } from "@/components/layout/Organisation";
import { Logged } from "../_components/wiring";

/** An error as the server's arrives, with a digest, so the example tells the site of nothing. */
const THROWN = Object.assign(new Error("An error occurred in the Server Components render."), { digest: "1" });

/** A public page that threw, its button logged. */
export function ErrorMainExample() {
  return <Logged>{(log) => <ErrorMain as="div" error={THROWN} retry={log("retry")} />}</Logged>;
}

/** The name of the organisation whose pages the example is on (useOrganisation()). */
export function OrganisationName() {
  return <strong>{useOrganisation().name}</strong>;
}
