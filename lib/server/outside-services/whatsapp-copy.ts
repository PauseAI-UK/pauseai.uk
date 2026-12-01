// The problems of the WhatsApp binding (./whatsapp.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// It can happen in a job or not. In a job, staff see it on the job's page and in the email. Not in a job, it's kept
// as an error (lib/oversight/errors-seen.server.ts): on the errors page, and emailed to staff.
import { defineProblems } from "@/lib/problems";

export const whatsAppProblems = defineProblems("server", {
  // Meta didn't say how many people our WhatsApp account can text a day, so the fewest are, till it does.
  whatsAppLimitUnknown: "WhatsApp didn't say our daily limit, so texts go to no more than 250 people a day",
});
