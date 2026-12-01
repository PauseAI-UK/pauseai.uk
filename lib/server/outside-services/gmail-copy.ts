// The problems of the Gmail binding (./gmail.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// It can happen in a job or not. In a job, staff see it on the job's page and in the email. Not in a job, it's kept
// as an error (lib/oversight/errors-seen.server.ts): on the errors page, and emailed to staff.
import { defineProblems } from "@/lib/problems";

export const gmailProblems = defineProblems("server", {
  // An email went by Gmail, but Gmail wouldn't say its Message-ID. Replies to it may not find their letter.
  messageIdUnknown: "Gmail wouldn't say which Message-ID an email went with",
});
