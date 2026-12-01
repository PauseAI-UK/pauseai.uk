// Our forms: each one's name, as a form entry's `form` has it, and every phrase
// that mentions it, for staff and for the person (docs/domain-concepts.md,
// "Form entries"). Every list of the forms and of their words is made from
// this one. What a yes on a form means is its row of the `forms` table, which
// the consent rules read: a form is in both, or
// netlify/database/check-constraints.test.ts fails.
import type { Reason } from "./contact-permissions";

/** The reasons a form's yes can have in the consent answers (forms.yes_reason), each with its words on the pages. */
export const FORM_YES_REASONS = ["asked", "signed-up", "wrote", "joined-whatsapp"] as const satisfies readonly Reason[];

/** A form's phrases. */
export type FormWords = {
  /** Its name for staff: in the supporters list, the dashboard's chart and a supporter's history. */
  name: string;
  /** Where an answer came from, on a supporter's page: "Agreed on the march sign-up". */
  from: string;
  /** How a supporter whose first record it is first came, at the top of their page. */
  firstCame: string;
  /** Where the person said something, as the contact preferences page tells them: "you agreed when you signed up for…". */
  when: string;
  /** Where they ticked its box, in the email to someone who has stopped our bulk email: for a form with a box that takes an email. */
  where?: string;
};

/** A march's sign-up, whichever march it was for, as the person is told of it. */
const MARCH_SIGNUP = {
  from: "the march sign-up",
  firstCame: "first came by signing up for the march",
  when: "when you signed up for the March Against AI Extinction",
  where: "the March Against AI Extinction sign-up",
};

/**
 * The forms: Email your MP, pauseai.info's old letter form, each march's
 * sign-up, a paper sign-up, an upload of our WhatsApp community as an admin
 * exports it, and its waiting room, which is joining the community too, as
 * the person sees it. The dashboard's chart stacks them in this order and
 * colours each by its place, so a new form goes last.
 */
export const FORMS = {
  "email-your-mp": {
    name: "Letter",
    from: "their letter to their MP",
    firstCame: "first came by writing to their MP",
    when: "when you wrote to your MP",
    where: "our Email your MP form",
  },
  "web-form": {
    name: "pauseai.info letter",
    from: "their pauseai.info letter",
    firstCame: "first came by writing to their MP on pauseai.info",
    when: "when you wrote to your MP",
  },
  "march-2026-11": { name: "November 2026 march sign-up", ...MARCH_SIGNUP },
  "march-2027-04": { name: "April 2027 march sign-up", ...MARCH_SIGNUP },
  "paper-signup": {
    name: "Paper sign-up",
    from: "a paper sign-up form",
    firstCame: "first came on a paper sign-up form",
    when: "on a paper sign-up form",
  },
  "whatsapp-community": {
    name: "WhatsApp community",
    from: "our WhatsApp community",
    firstCame: "first came via WhatsApp community",
    when: "when you joined our WhatsApp community",
  },
  "whatsapp-join": {
    name: "WhatsApp waiting room",
    from: "our WhatsApp waiting room",
    firstCame: "first came via WhatsApp waiting room",
    when: "when you joined our WhatsApp community",
  },
  // pauseai.info's letters from before its form had a consent box, 23 September 2026, when writing was the yes.
  "web-form-before-box": {
    name: "⁂ pauseai.info letter, before it asked about emails",
    from: "their pauseai.info letter",
    firstCame: "first came by writing to their MP on pauseai.info",
    when: "when you wrote to your MP",
  },
} as const satisfies Record<string, FormWords>;

/** A form's name, as form_entries.form has it. */
export type FormName = keyof typeof FORMS;

export const FORM_NAMES = Object.keys(FORMS) as FormName[];

/** The marches' sign-ups, one form a march, each named march-<year>-<month>. */
export const MARCH_FORMS: readonly FormName[] = FORM_NAMES.filter((form) => form.startsWith("march-"));

/** Our WhatsApp community's forms: a member in an upload of it, or someone let in from its waiting room. */
export const WHATSAPP_FORMS: readonly FormName[] = ["whatsapp-community", "whatsapp-join"];

/** One phrase of every form that has it, by the form's name. */
export function formWords(phrase: keyof FormWords): Record<string, string> {
  return Object.fromEntries(
    FORM_NAMES.flatMap((form) => {
      const words: FormWords = FORMS[form];
      const said = words[phrase];
      return said === undefined ? [] : [[form, said]];
    }),
  );
}
