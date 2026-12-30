// Our forms: each one's name, as a form entry's `form` has it, and every phrase
// that mentions it, for staff and for the person (docs/concepts/supporters.md,
// "Form entries"). Every list of the forms and of their words is made from
// this one. What a yes on a form means is its row of the `forms` table, which
// the consent rules read: a form is in both, or
// netlify/database/check-constraints.test.ts fails.

/**
 * What Luma said when a form asked it to register someone for an event
 * (form_entry_luma's status): it took them, declined them, the site has no
 * key for it, or it failed, so the Luma import tries again.
 */
export type RegisteringStatus = "added" | "skipped" | "not-configured" | "failed";

/**
 * How long after someone signs up the Luma import tries again to register
 * them for an event Luma failed, as a Postgres interval. Each failed try is
 * a problem on the import's run, so one that keeps failing alerts staff and
 * turns the jobs' health check red; past this, the import stops, so a
 * registration Luma never takes doesn't keep that check red until the event.
 */
export const RETRY_REGISTERING_FOR = "3 days";

/** A form's phrases, and whether it's a march's sign-up. */
export type FormWords = {
  /** Whether it's a march's sign-up, so someone who filled it in has signed up for a march (MARCH_FORMS). */
  march: boolean;
  /** Its name for staff: in the supporters list, the dashboard's chart and a supporter's history. */
  name: string;
  /** A yes on it, on a supporter's page, with when: "Ticked the box on the march sign-up, 16 Oct 2026". */
  yes: (when: string) => string;
  /** A yes on it, as the contact preferences page tells the person, after "Why:". */
  yesToThem: string;
  /** Where another answer came from, on a supporter's page: "Left the box unticked on the march sign-up". */
  from: string;
  /** How a supporter whose first record it is first came, at the top of their page. */
  firstCame: string;
  /** Where the person said something else, as the contact preferences page tells them: "you left the box unticked when you signed up for…". */
  when: string;
  /** Where they ticked its box, in the email to someone who has stopped our bulk email: for a form with a box that takes an email. */
  where?: string;
};

/** A form's phrases that are words alone. */
type Phrase = "name" | "yesToThem" | "from" | "firstCame" | "when" | "where";

/** The sign-up of a march called `march`, whichever of its marches it was for, as the person is told of it. */
const marchSignup = (march: string) => ({
  march: true,
  yes: (when: string) => `Ticked the box on the march sign-up, ${when}`,
  yesToThem: `you ticked the box when you signed up for the ${march}.`,
  from: "the march sign-up",
  firstCame: "first came by signing up for the march",
  when: `when you signed up for the ${march}`,
  where: `the ${march} sign-up`,
});

/** The form of an open letter to a university, whichever it is. */
const openLetter = (university: string) => ({
  march: false,
  yes: (when: string) => `Ticked the box when signing the open letter to ${university}, ${when}`,
  yesToThem: `you ticked the box when you signed the open letter to ${university}.`,
  from: `the open letter to ${university}`,
  firstCame: `first came by signing the open letter to ${university}`,
  when: `when you signed the open letter to ${university}`,
  where: `the open letter to ${university}`,
});

/** The March to Freeze AI's form's sign-up for no march, "somewhere else": to be told of one near them, so not a march's sign-up. */
const MARCH_INTEREST = {
  march: false,
  yes: (when: string) => `Ticked the box when asking to be told of a march near them, ${when}`,
  yesToThem: "you ticked the box when you asked us to tell you about a march near you.",
  from: "asking to be told of a march near them",
  firstCame: "first came by asking to be told of a march near them",
  when: "when you asked us to tell you about a march near you",
  where: "the March to Freeze AI's form",
};

/**
 * Every organisation's forms, each the organisation's whose row of the
 * `forms` table it is: Email your MP, pauseai.info's old letter form, each
 * march's sign-up, a paper sign-up, an upload of our WhatsApp community as
 * an admin exports it, its waiting room, which is joining the community
 * too, as the person sees it, a conference's sign-up, March to Freeze AI's
 * march's sign-up, a bulk upload, which every organisation that offers
 * it has a row for, and the March to Freeze AI's form's sign-ups for no
 * march. The dashboard's chart stacks them in this order and colours each
 * by its place, so a new form goes last.
 */
export const FORMS = {
  "email-your-mp": {
    name: "Letter",
    march: false,
    yes: (when: string) => `Ticked the box on their letter to their MP, ${when}`,
    yesToThem: "you ticked the box when you wrote to your MP.",
    from: "their letter to their MP",
    firstCame: "first came by writing to their MP",
    when: "when you wrote to your MP",
    where: "our Email your MP form",
  },
  "web-form": {
    name: "pauseai.info letter",
    march: false,
    yes: (when: string) => `Ticked the box on their pauseai.info letter, ${when}`,
    yesToThem: "you ticked the box when you wrote to your MP.",
    from: "their pauseai.info letter",
    firstCame: "first came by writing to their MP on pauseai.info",
    when: "when you wrote to your MP",
  },
  "march-2026-11": { name: "November 2026 march sign-up", ...marchSignup("March Against AI Extinction") },
  // London's sign-ups for the March to Freeze AI that aren't kept as `march-freeze`. No form makes one.
  "march-2027-04": { name: "London 2027 march sign-up", ...marchSignup("March to Freeze AI") },
  "paper-signup": {
    name: "Paper sign-up",
    march: false,
    yes: (when: string) => `Signed up on a paper form, ${when}`,
    yesToThem: "you signed up on a paper form.",
    from: "a paper sign-up form",
    firstCame: "first came on a paper sign-up form",
    when: "on a paper sign-up form",
  },
  "whatsapp-community": {
    name: "WhatsApp community",
    march: false,
    yes: (when: string) => `In our WhatsApp community, uploaded ${when}`,
    yesToThem: "you joined our WhatsApp community.",
    from: "our WhatsApp community",
    firstCame: "first came via WhatsApp community",
    when: "when you joined our WhatsApp community",
  },
  "whatsapp-join": {
    name: "WhatsApp waiting room",
    march: false,
    yes: (when: string) => `Asked to join our WhatsApp community by messaging us, ${when}`,
    yesToThem: "you messaged us on WhatsApp and asked to join our community.",
    from: "our WhatsApp waiting room",
    firstCame: "first came via WhatsApp waiting room",
    when: "when you joined our WhatsApp community",
  },
  // pauseai.info's letters from before its form had a consent box, 23 September 2026, when writing was the yes.
  "web-form-before-box": {
    name: "pauseai.info letter, before it asked about emails",
    march: false,
    yes: (when: string) => `Wrote to their MP on pauseai.info before it asked about emails, ${when}`,
    yesToThem: "you wrote to your MP with us.",
    from: "their pauseai.info letter",
    firstCame: "first came by writing to their MP on pauseai.info",
    when: "when you wrote to your MP",
  },
  "pausecon-london-2027": {
    name: "PauseCon UK 2027 sign-up",
    march: false,
    yes: (when: string) => `Ticked the box on the PauseCon UK 2027 sign-up, ${when}`,
    yesToThem: "you ticked the box when you signed up for PauseCon UK 2027.",
    from: "the PauseCon UK 2027 sign-up",
    firstCame: "first came by signing up for PauseCon UK 2027",
    when: "when you signed up for PauseCon UK 2027",
    where: "the PauseCon UK 2027 sign-up",
  },
  // The US cities' sign-ups for it that aren't kept as `march-freeze`. No form makes one.
  "march-2027-02": { name: "US 2027 march sign-up", ...marchSignup("March to Freeze AI") },
  // A list of people from anywhere else, imported with an email for each.
  "bulk-upload": {
    name: "Bulk upload",
    march: false,
    yes: (when: string) => `In a bulk import, ${when}`,
    yesToThem: "you signed up to hear from us, and we imported your details.",
    from: "a bulk import",
    firstCame: "first came in a bulk import",
    when: "when you signed up to hear from us",
  },
  // From someone in an organisation's own country. Each organisation whose country the form offers has a row for
  // it, as the sign-up is kept by that country's, and asks what its march's sign-up asks.
  "march-interest": { name: "March to Freeze AI, somewhere else", ...MARCH_INTEREST },
  // From someone in any other country, who gives their city, kept by March to Freeze AI: it has no box, and the
  // email given is the yes.
  "march-interest-city": { name: "March to Freeze AI, another country", ...MARCH_INTEREST },
  "cambridge-open-letter": { name: "Cambridge open letter", ...openLetter("Cambridge") },
  // For any city's march. Each organisation that keeps some has a row for it, which says what its box is a yes to.
  "march-freeze": { name: "March to Freeze AI sign-up", ...marchSignup("March to Freeze AI") },
} as const satisfies Record<string, FormWords>;

/** A form's name, as form_entries.form has it. */
export type FormName = keyof typeof FORMS;

export const FORM_NAMES = Object.keys(FORMS) as FormName[];

/** A form whose box is a yes to email, so it has words for where it was ticked (FormWords' `where`). */
export type EmailBoxForm = {
  [Form in FormName]: (typeof FORMS)[Form] extends { where: string } ? Form : never;
}[FormName];

/** The marches' sign-ups, one form a march, as each form's own entry says (FormWords' `march`). */
export const MARCH_FORMS: readonly FormName[] = FORM_NAMES.filter((form) => FORMS[form].march);

/** The sign-ups to be told of a march nearby, by someone with none near them: the March to Freeze AI's form's "somewhere else". */
export const MARCH_INTEREST_FORMS: readonly FormName[] = ["march-interest", "march-interest-city"];

/** The conferences' sign-up forms, each conference's own. */
export const CONFERENCE_FORMS: readonly FormName[] = ["pausecon-london-2027"];

/** The open letters' forms, each letter's own. */
export const OPEN_LETTER_FORMS: readonly FormName[] = ["cambridge-open-letter"];

/** Our WhatsApp community's forms: a member in an upload of it, or someone let in from its waiting room. */
export const WHATSAPP_FORMS: readonly FormName[] = ["whatsapp-community", "whatsapp-join"];

/** One phrase of every form that has it, by the form's name: every form has each but `where`. */
export function formWords(phrase: Exclude<Phrase, "where">): Record<FormName, string>;
export function formWords(phrase: "where"): Record<EmailBoxForm, string>;
export function formWords(phrase: Phrase): Partial<Record<FormName, string>> {
  return Object.fromEntries(
    FORM_NAMES.flatMap((form) => {
      const words: FormWords = FORMS[form];
      const said = words[phrase];
      return said === undefined ? [] : [[form, said]];
    }),
  );
}

/** The phrases of the form an answer came from, if its source is one of our forms. */
export function formOf(source: string | null | undefined): FormWords | undefined {
  return source && Object.hasOwn(FORMS, source) ? FORMS[source as FormName] : undefined;
}
