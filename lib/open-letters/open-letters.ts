import { FORMS, type EmailBoxForm } from "@/lib/supporters/forms";
import type { FormResult, RefusedFields } from "@/lib/form-result";
import type { SpamReason } from "@/lib/content/spam-check";

// What an open letter to a university is, and what its form and the page its
// emailed link opens hand to and fro (docs/concepts/supporters.md, "Open
// letters"). Each letter, with its words and who can sign it, is an entry of
// OPEN_LETTERS (lib/content/pauseai-uk/open-letters/index.ts).

/** What someone signing is at the university. The database's CHECKs list the same (netlify/database/check-constraints.test.ts). */
export const SIGNER_ROLES = ["undergraduate", "postgraduate", "staff", "alumni"] as const;
export type SignerRole = (typeof SIGNER_ROLES)[number];

/** A prominent signatory, added once they've approved their name and their exact words; `quote` is null for one who gave none. */
export type ProminentSignatory = { name: string; role: string; quote: string | null };

/** One open letter, whole: a letter lacking a part doesn't compile. */
export type OpenLetter = {
  /** The university, as in "Open letter to Cambridge". */
  university: string;
  /** The letter's page. The page its emailed link opens is under it (signPath). */
  path: string;
  /** The page of the local group whose letter it is. */
  groupPath: string;
  /** The form its signatures are entries of, a form of its own for each letter. */
  form: EmailBoxForm;
  /** Where to write to be removed, or to sign as someone prominent. */
  contact: string;
  /** What the crowd of signatories spells, a line each. */
  spells: readonly string[];
  /** The email domains whose addresses can sign, and those under them, such as trin.cam.ac.uk. */
  domains: readonly string[];
  /** An address as the university gives them, shown in the empty box. */
  emailExample: string;
  colleges: readonly string[];
  /** The letter, a paragraph each. */
  paragraphs: readonly string[];
  /** Who sent the letter, a paragraph each. */
  about: readonly string[];
  prominent: readonly ProminentSignatory[];
};

/** How long an emailed link can be used to sign. */
export const SIGN_LINK_DAYS = 7;
/** The longest name the form takes. */
export const NAME_LENGTH = 100;
/** What the form sends as the college of someone with none. */
export const NO_COLLEGE = "none";

/** Someone who chose to have their name shown: `number` 1 is the first to have signed. */
export type Signatory = { number: number; name: string; college: string | null };
/** Who has signed a letter: how many, and those who chose to be named, first to sign first. */
export type Signatures = { count: number; named: Signatory[] };

/** The letter's form as it's sent. Everything in it is whatever the browser sent. */
export type SigningInput = {
  name: string;
  email: string;
  college: string;
  role: string;
  showName: boolean;
  consent: boolean;
  utmSource: string;
  turnstileToken: string;
};

/** A form that's been checked, as it's kept until its link is used. */
export type SigningRequest = {
  name: string;
  email: string;
  college: string | null;
  role: SignerRole;
  showName: boolean;
  consent: boolean;
  utmSource: string | null;
};

/** What's wrong with each field of a form that can't be taken. */
export type SigningFaults = RefusedFields<
  "invalid",
  {
    name: "missing" | "too-long";
    email: "missing" | "not-email" | "not-university";
    college: "missing";
    role: "missing";
  }
>["fields"];

/** The answer to the form: a link is on its way to `sent`, or why not. */
export type SigningAsked = FormResult<AskRefusal, { sent: string }, { invalid: { fields: SigningFaults } }>;
/** Why the form's answer is no: the spam check, a field's fault, or an email that couldn't go. */
export type AskRefusal = SpamReason | "invalid" | "not-sent";

/** The answer to the button on the page the link opens. */
export type SigningDone = FormResult<"link-expired", { number: number }>;

/** The page that a link with `token` opens. */
export const signPath = (letter: OpenLetter, token: string): string => `${letter.path}/sign/${token}`;

/** Whether `email`, already trimmed and in lower case, is at one of the university's domains. */
export function atUniversity({ domains }: OpenLetter, email: string): boolean {
  const host = email.slice(email.lastIndexOf("@") + 1);
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

const isRole = (role: string): role is SignerRole => (SIGNER_ROLES as readonly string[]).includes(role);

/** The name's fault, if it has one. */
function nameFault(name: string): SigningFaults["name"] {
  if (!name) return "missing";
  return name.length > NAME_LENGTH ? "too-long" : undefined;
}

/** The address's fault, if it has one. */
function emailFault(letter: OpenLetter, email: string): SigningFaults["email"] {
  if (!email) return "missing";
  if (!/^[^\s@<>,"]+@[a-z0-9.-]+$/.test(email)) return "not-email";
  return atUniversity(letter, email) ? undefined : "not-university";
}

/** The form checked: the request to keep, or what's wrong with each field. */
export function checkSigning(
  letter: OpenLetter,
  input: SigningInput,
): { request: SigningRequest } | { faults: SigningFaults } {
  // Any run of white space is one space, so a name can't be spread over lines.
  const name = input.name.trim().replace(/\s+/g, " ");
  // Without a tag: js123+anything@ reaches js123@'s inbox, which would otherwise sign once for each.
  const email = input.email
    .trim()
    .toLowerCase()
    .replace(/\+[^@]*@/, "@");
  const faults: SigningFaults = {};
  const wrongName = nameFault(name);
  if (wrongName) faults.name = wrongName;
  const wrongEmail = emailFault(letter, email);
  if (wrongEmail) faults.email = wrongEmail;
  const college = input.college === NO_COLLEGE ? null : letter.colleges.find((one) => one === input.college);
  if (college === undefined) faults.college = "missing";
  const role = isRole(input.role) ? input.role : undefined;
  if (!role) faults.role = "missing";
  if (Object.keys(faults).length > 0 || college === undefined || !role) return { faults };
  const { showName, consent } = input;
  return { request: { name, email, college, role, showName, consent, utmSource: input.utmSource || null } };
}

/** Where someone signed, as the email about "No bulk emails" says it. */
export const signedWhere = (letter: OpenLetter): string => FORMS[letter.form].where;
