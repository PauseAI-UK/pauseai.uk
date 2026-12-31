import { privacyLine } from "@/lib/content/privacy-line";
import type { SignerRole, SigningFaults } from "@/lib/open-letters/open-letters";
import { plural } from "@/lib/content/plural";

/** The words of every open letter's page, its form, its email and the page the email's link opens. */
export const openLetterCopy = {
  meta: {
    title: (university: string) => `Open letter to ${university}`,
    description: (university: string) => `We're asking ${university} University to post a warning about AI`,
  },
  title: (university: string) => `We're asking ${university} University to post a warning about AI`,
  signed: (n: number) => `${plural(n, "person has", "people have")} signed`,
  /** What the switch between the letters' pages chooses, for a screen reader. */
  switch: "University",
  signLink: "Sign the letter",
  letter: "The letter",
  form: {
    title: "Sign it",
    name: "Full name",
    email: (university: string) => `${university} email`,
    domainsHelp: "Which emails work?",
    domains: (domains: readonly string[]) =>
      `You can sign with an email address ending in ${new Intl.ListFormat("en-GB", { type: "disjunction" }).format(domains)}.`,
    emailHint: "We'll email you a link to confirm your signature. Your address is never shown.",
    college: "College",
    chooseCollege: "Choose your college",
    noCollege: "No college",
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
      name: "Please enter your full name.",
      email: "Please enter your university email.",
      college: "Please choose your college.",
      role: "Please choose your role at the University.",
    } satisfies Record<keyof SigningFaults, string>,
    failed: "Sorry, that didn't go through, so you have not signed yet. Please try again in a minute.",
  },
  sent: {
    title: "Check your email",
    body: (email: string) => `We've sent a link to ${email}. Click it to confirm your signature.`,
  },
  linkEmail: {
    subject: (university: string) => `Confirm your signature on PauseAI ${university}'s open letter`,
    body: (university: string, link: string, days: number) =>
      `Click here to confirm your signature on PauseAI ${university}'s open letter to the University:\n\n${link}\n\nThe link works for ${days} days. If this wasn't you, ignore this email.`,
  },
  confirm: {
    ask: (university: string) =>
      `Please click the button below to confirm your signature to PauseAI ${university}'s open letter. Your signature won't count until you do.`,
    button: "Confirm my signature",
  },
  signedNow: "Thank you. You've signed the letter. Please share this page with your friends!",
  expired: "This link has expired",
  signatories: {
    title: "Signatories",
    prominent: "Prominent signatories",
    invite: "Are you an academic, a Fellow or a public figure who supports the letter? Email",
    named: "Signed by",
    others: (n: number) => `and ${n} ${plural(n, "other", "others")}`,
  },
  about: {
    title: "About us",
    group: "Visit our group page",
    notOfficial: (university: string) =>
      `This is a student campaign. It is not an official University of ${university} website.`,
  },
};
