// The problems of finding a place: Photon (./photon.server.ts) and Google Maps' links (./google-maps.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// No job reports these: each is kept as an error (lib/oversight/errors-seen.server.ts), on the errors page and
// emailed to staff. Each says what the person saw, if anything.
import { defineProblems } from "@/lib/problems";

export const placesProblems = defineProblems("server", {
  // Staff looking for a text's place get no matches, or a place from a Google Maps link without its address.
  photonDown: "Photon couldn't be asked about a place",
  // Staff who pasted a short Google Maps link get no place for it, and can search instead.
  mapsLinkUnfollowed: "A short Google Maps link couldn't be followed",
});
