// Where the broadcasts' pages are, for their Server Actions (./actions.ts,
// ./start-actions.ts) to show afresh and go to.

import { staffHref } from "@/lib/staff-links";

/** The list of broadcasts. */
export const LIST = staffHref.broadcasts;

/** A broadcast's own page. */
export const pageOf = (id: number) => staffHref.broadcast(id);
