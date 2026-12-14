// The words that mean each of PauseAI UK's places, as its events name them:
// each local group's, which its page lists the calendar's events by
// (./local-groups.ts, lib/site-events.ts), and each of the calendar's place
// tags, which the Luma import tags a new event with (placeWords in its
// entry, lib/organisations.ts). Each place's own name is among them. Kent
// is a tag with no group page.

export const PLACE_WORDS = {
  Scotland: ["Glasgow", "Scotland", "Edinburgh"],
  Manchester: ["Manchester", "Salford"],
  "West of England": ["Bristol", "Bath", "West of England", "Southwest"],
  Leicester: ["Leicester", "Leicestershire"],
  Cambridge: ["Cambridge", "Cambridgeshire"],
  Oxford: ["Oxford", "Oxfordshire"],
  London: ["London"],
  // Luma gives its city as Tunbridge Wells or Royal Tunbridge Wells.
  Kent: ["Kent", "Tunbridge Wells"],
} as const satisfies Record<string, readonly string[]>;
