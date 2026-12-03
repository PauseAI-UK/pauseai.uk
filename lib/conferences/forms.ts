// Reads a conference's form (lib/staff-forms.ts has the readers every form uses).
import { refused, type FormResult } from "@/lib/form-result";
import { typedText } from "@/lib/staff-forms";
import { isConferenceSlug, isNight, type ConferenceFields } from "./conferences";

/** Each value the form sends under `name`, which its own tick boxes fill in: thrown on one that isn't text. */
function ticked(form: FormData, name: string): string[] {
  return form.getAll(name).map((value) => {
    if (typeof value !== "string") throw new Error(`A conference's form came with a "${name}" that isn't one`);
    return value;
  });
}

/**
 * A conference's name, nights and events from its form. The name is typed,
 * and refused when it's blank. The nights and events are its own tick
 * boxes', so a night that isn't a day is thrown on.
 */
export function conferenceFrom(form: FormData): FormResult<"no-name", { fields: ConferenceFields }> {
  const nights = ticked(form, "nights");
  if (!nights.every(isNight)) throw new Error("A conference's form came with a night that isn't a day");
  const name = typedText(form, "name");
  if (!name) return refused("no-name");
  return {
    ok: true,
    fields: { name, nights: [...new Set(nights)].sort(), events: [...new Set(ticked(form, "events"))] },
  };
}

/** A new conference's slug as staff typed it, in lower case: refused when it can't be one (isConferenceSlug). */
export function conferenceSlugFrom(form: FormData): FormResult<"bad-slug", { slug: string }> {
  const slug = typedText(form, "slug").toLowerCase();
  return isConferenceSlug(slug) ? { ok: true, slug } : refused("bad-slug");
}
