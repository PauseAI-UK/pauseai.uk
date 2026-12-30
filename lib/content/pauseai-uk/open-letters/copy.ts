import { privacyLine } from "@/lib/content/privacy-line";
import type { SignerRole, SigningFaults } from "@/lib/open-letters/open-letters";
import { plural } from "@/lib/content/plural";

type Faults = { [Field in keyof Required<SigningFaults>]: Record<NonNullable<SigningFaults[Field]>, string> };

/** The words of every open letter's page, its form, its email and the page the email's link opens. */
export const openLetterCopy = {
  meta: {
    title: (university: string) => `Open letter to ${university}`,
    description: (university: string) =>
      `⁂ Students, staff and alumni are asking the University of ${university} to post a warning about AI. Read the letter and add your name.`,
  },
  title: (university: string) => `We're asking ${university} University to post a warning about AI`,
  signed: (n: number) => `⁂ ${plural(n, "person has", "people have")} signed`,
  crowd: (university: string, n: number) =>
    `⁂ A crowd of students in gowns, one for each signature, spelling out PauseAI ${university}. ${n} ${plural(n, "person has", "people have")} signed.`,
  someone: (university: string) => `⁂ Someone at ${university}`,
  signature: (n: number) => `⁂ Signature ${n}`,
  signLink: "Sign the letter",
  letter: "The letter",
  form: {
    title: "Sign it",
    name: "Full name",
    email: (university: string) => `${university} email`,
    domainsHelp: "⁂ Which email addresses count",
    domains: (domains: readonly string[]) =>
      `You can sign with an email address ending in ${new Intl.ListFormat("en-GB", { type: "disjunction" }).format(domains)}.`,
    emailHint: "We'll email you a link to confirm your signature. Your address is never shown.",
    college: "College",
    chooseCollege: "Choose your college",
    noCollege: "⁂ No college",
    role: "I am a",
    chooseRole: "Choose one",
    roles: {
      undergraduate: "Undergraduate",
      postgraduate: "Postgraduate",
      staff: "Member of staff",
      alumni: "Former student",
    } satisfies Record<SignerRole, string>,
    showName: "Show my name and college publicly on this page",
    consent: "Email me PauseAI UK Updates",
    submit: "Sign the letter",
    ...privacyLine,
    faults: {
      name: { missing: "Please enter your full name.", "too-long": "⁂ Please enter a shorter name." },
      email: {
        missing: "Please enter your university email.",
        "not-email": "⁂ Please check this email address.",
        "not-university":
          "⁂ Please use an email address from the University, as a student, member of staff or alumnus.",
      },
      college: { missing: "Please choose your college." },
      role: { missing: "Please choose your role at the University." },
    } satisfies Faults,
    failed: "Sorry, that didn't go through, so you have not signed yet. Please try again in a minute.",
  },
  sent: {
    title: "⁂ Check your email",
    body: (email: string, days: number) =>
      `⁂ We've sent a link to ${email}. Open it to confirm your signature. It works for ${days} days.`,
  },
  linkEmail: {
    subject: (university: string) => `⁂ Confirm your signature on the open letter to ${university}`,
    body: (university: string, link: string, days: number) =>
      `⁂ Follow this link to sign the open letter to ${university}:\n\n${link}\n\nIt works for ${days} days. If you didn't ask for it, you can ignore this email, and nothing will be signed.`,
  },
  // To an address that has signed already, whose form was sent again: only its owner is told.
  alreadyEmail: {
    subject: (university: string) => `⁂ You've already signed the open letter to ${university}`,
    body: (university: string, link: string) =>
      `⁂ Someone asked to sign the open letter to ${university} with this email address, which has already signed it. There's nothing more to do.\n\n${link}`,
  },
  confirm: {
    title: (university: string) => `⁂ Sign the open letter to ${university}`,
    as: (name: string) => `⁂ You're signing as ${name}.`,
    shown: "⁂ Your name and college will be shown publicly on the letter's page.",
    hidden: "⁂ Your name won't be shown.",
    button: "Sign the letter",
    failed: "⁂ Sorry, that didn't work. Please try again.",
  },
  done: {
    title: "Thank you",
    body: (n: number) => `⁂ You've signed the letter. You are signature ${n}.`,
    back: "See yourself in the crowd",
  },
  expired: {
    title: "⁂ This link no longer works",
    body: "⁂ It has been used already, or it's too old. If you haven't signed yet, fill in the form again.",
    back: "⁂ Go to the letter",
  },
  signatories: {
    title: "Signatories",
    prominent: "Prominent signatories",
    invite: "Are you an academic, a Fellow or a public figure who supports the letter? Email",
    named: "Signed by",
    others: (n: number) => `⁂ and ${n} ${plural(n, "other", "others")}`,
  },
  about: {
    title: "About us",
    group: "Visit our group page",
    notOfficial: (university: string) =>
      `This is a student campaign. It is not an official University of ${university} website.`,
  },
};
