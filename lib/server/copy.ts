// The problems the public site's routes report (lib/problems.ts). Each outside service's binding declares its
// own beside it, in lib/server/outside-services/, under the same feature, "server", so that rewording one reaches
// only the pages that call that service; reading an email's are in lib/email-parsing/copy.ts.
import { defineProblems } from "@/lib/problems";

export const serverProblems = defineProblems("server", {
  // No job reports these: each is kept as an error (lib/oversight/errors-seen.server.ts), on the errors page and
  // emailed to staff, but for errorNotKept, which only reaches Netlify's logs. Each says what the person saw, if
  // anything.

  // A visitor sending a letter gets an error, and the letter is lost unless they try again.
  letterNotKept: "A letter couldn't be kept",
  // A march sign-up that couldn't be saved here. The visitor gets Luma's answer, worked or failed.
  signUpNotKept: "A march sign-up couldn't be kept",
  // A march sign-up with no Luma key set. The visitor is told they're registered, and their details are kept for the
  // Luma import to send once there's a key.
  lumaNotConfigured: "A march sign-up couldn't go to Luma, as its organisation has no Luma key",
  // The signatories list's API answers with an error.
  signatoriesUnread: "The signatories couldn't be read",
  // A request from Postmark or the march form that isn't JSON, treated as empty.
  badBody: (p: { from: "Postmark" | "The march form" }) => `${p.from} sent a body that isn't JSON`,
  // An error, or a problem above, that couldn't be kept or emailed about, as the database or the email failed.
  errorNotKept: "An error couldn't be kept or emailed about",
});
