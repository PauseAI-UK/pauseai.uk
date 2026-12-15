// What every visitors' form checks of a name and an email address, on the
// server, where it counts: the browser's `required` and type="email" are
// only a convenience, and a form's route can be posted to directly. A name
// goes in the From line of an email, as the sender of a letter, so it's
// kept to a line of a sensible length.
import { looksLikeEmail } from "./email-address";

/** Longer than any real name. */
const MAX_NAME_LENGTH = 100;
/** The longest address SMTP allows. */
const MAX_EMAIL_LENGTH = 254;
/** Control characters, which a line of text never has. */
export const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** What's wrong with a line of text, already trimmed, that must be given, if anything: none, or too long or with a control character. */
export function lineWrong(value: string, max: number): "missing" | "check" | undefined {
  if (!value) return "missing";
  return value.length > max || CONTROL_CHARS.test(value) ? "check" : undefined;
}

/** What's wrong with a name, already trimmed, if anything. */
export const nameWrong = (name: string) => lineWrong(name, MAX_NAME_LENGTH);

/** What's wrong with an email address, already trimmed, if anything: none, or not one, loosely, as Luma and Postmark check it properly. */
export function emailWrong(email: string): "missing" | "invalid" | undefined {
  if (!email) return "missing";
  return email.length > MAX_EMAIL_LENGTH || CONTROL_CHARS.test(email) || !looksLikeEmail(email) ? "invalid" : undefined;
}
