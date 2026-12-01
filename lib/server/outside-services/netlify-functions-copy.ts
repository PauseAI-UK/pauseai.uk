// The problems of the Netlify functions binding (./netlify-functions.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
import { defineProblems } from "@/lib/problems";

export const netlifyFunctionProblems = defineProblems("server", {
  // An import of sign-ups registered people on Luma, and they're copied at the next scheduled run instead.
  lumaImportNotStarted: "The Luma import couldn't be started after importing sign-ups",
});
