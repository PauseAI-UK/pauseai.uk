// Where the broadcasts' pages are, for their Server Actions (./actions.ts,
// ./start-actions.ts) to show afresh and go to.

/** The list of broadcasts. */
export const LIST = "/staff/supporters/broadcasts";

/** A broadcast's own page. */
export const pageOf = (id: number) => `${LIST}/${id}`;
