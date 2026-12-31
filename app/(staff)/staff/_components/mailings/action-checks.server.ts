import { staffHref } from "@/lib/staff-links";
import "server-only";
import { notFound } from "next/navigation";
import { mailingAudience } from "@/lib/mailings/records.server";

// What the mailing pages' Server Actions share (./actions.ts, ./pick-actions.ts).

/**
 * Turns away a mailing to supporters: every staff member can use these
 * actions, but only those with the supporters permission its own.
 */
export async function toPoliticians(id: number): Promise<void> {
  if ((await mailingAudience(id)) === "supporters") notFound();
}

/** A mailing's own page. */
export const pageOf = (id: number) => staffHref.mailing(id);
