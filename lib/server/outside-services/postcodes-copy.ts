// The problems of the postcodes.io binding (./postcodes.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// No job reports these: each is kept as an error (lib/oversight/errors-seen.server.ts), on the errors page and
// emailed to staff. Each says what the person saw, if anything.
import { defineProblems } from "@/lib/problems";

export const postcodesProblems = defineProblems("server", {
  // A visitor looking up a postcode, or staff searching near a place, gets a failed answer.
  postcodesDown: "postcodes.io couldn't be asked",
});
