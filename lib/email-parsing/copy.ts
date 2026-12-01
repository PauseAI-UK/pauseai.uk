// The problems of reading an email (./mime.server.ts).
// Its feature is "server", as lib/server/copy.ts's is, so each code starts "server.".
// It can happen in a job or not. In a job, staff see it on the job's page and in the email. Not in a job, it's kept
// as an error (lib/oversight/errors-seen.server.ts): on the errors page, and emailed to staff.
import { defineProblems, type SafeText } from "@/lib/problems";

export const mailParsingProblems = defineProblems("server", {
  // Reading an email in a charset we don't know: a job reading mail, or staff opening a letter. It's read as UTF-8.
  charsetUnknown: (p: { charset: SafeText }) =>
    `An email's charset isn't one we know, so its text may be garbled: ${p.charset}`,
});
