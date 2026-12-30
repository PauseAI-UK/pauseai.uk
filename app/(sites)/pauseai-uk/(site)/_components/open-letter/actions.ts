"use server";

// The open letters' Server Actions. Each is a public endpoint: the form's,
// past the spam check, and the one of the page its emailed link opens, which
// signs only with a link's token.
import { redirect } from "next/navigation";
import { letterNamed } from "@/lib/content/pauseai-uk/open-letters";
import { refused, type FormResult } from "@/lib/form-result";
import { SIGNED, type AskRefusal, type SigningFaults, type SigningInput } from "@/lib/open-letters/open-letters";
import { askToSign, sign } from "@/lib/open-letters/records.server";
import { checkNotSpam } from "@/lib/server/outside-services/turnstile.server";

const text = (value: unknown): string => (typeof value === "string" ? value : "");

/** The form of the letter called `name`: emails a link to sign it with. */
export async function askToSignNow(
  name: string,
  input: SigningInput,
): Promise<FormResult<AskRefusal, { sent: string }, { invalid: { fields: SigningFaults } }>> {
  const letter = letterNamed(text(name));
  // No page of ours sends another name.
  if (!letter) return refused("not-sent");
  const spam = await checkNotSpam({ turnstileToken: text(input.turnstileToken) });
  if (!spam.drop && spam.reason) return refused(spam.reason);
  return askToSign(letter, {
    name: text(input.name),
    email: text(input.email),
    college: text(input.college),
    role: text(input.role),
    showName: input.showName === true,
    consent: input.consent === true,
    utmSource: text(input.utmSource),
    turnstileToken: "",
  });
}

/** The button on the page a link opens: signs the letter called `name` with the link's `token`, and goes to it. */
export async function signNow(name: string, token: string): Promise<FormResult<"link-expired">> {
  const letter = letterNamed(text(name));
  if (!letter) return refused("link-expired");
  const done = await sign(letter, text(token));
  if (done.ok) redirect(`${letter.path}?${SIGNED}=1`);
  return done;
}
