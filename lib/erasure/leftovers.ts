// What an erasure couldn't clear, as codes in the address it goes to
// afterwards, which the supporters list reads back to say so.

import { staffHref } from "@/lib/staff-links";

/** What an erasure can leave behind when its clean-up fails. */
export const ERASE_LEFTOVERS = ["mail", "oneOffs", "replies"] as const;
export type EraseLeftover = (typeof ERASE_LEFTOVERS)[number];

/** Where an erasure goes afterwards: the list, saying so, and what couldn't be cleared, if anything. */
export function erasedPath(notCleared: EraseLeftover[]): string {
  if (!notCleared.length) return `${staffHref.supporters}?erased=1`;
  return `${staffHref.supporters}?erased=partly&why=${notCleared.join(",")}`;
}

/** The codes in an erasure's `why`; anything else in the address is left out. */
export function eraseLeftovers(why: string): EraseLeftover[] {
  const codes = why.split(",");
  return ERASE_LEFTOVERS.filter((leftover) => codes.includes(leftover));
}
