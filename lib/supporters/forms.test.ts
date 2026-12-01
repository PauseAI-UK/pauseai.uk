import { expect, it } from "vitest";
import { FORM_NAMES, FORMS, MARCH_FORMS, WHATSAPP_FORMS, formWords } from "./forms";

it("gives one phrase of every form by the form's name", () => {
  const names = formWords("name");
  expect(Object.keys(names)).toEqual(FORM_NAMES);
  expect(names["march-2027-04"]).toBe(FORMS["march-2027-04"].name);
  expect(formWords("from")["paper-signup"]).toBe(FORMS["paper-signup"].from);
});

it("leaves out of a phrase's list the forms without it", () => {
  // Where they ticked the box is only for a form with a box that takes an email.
  const where = formWords("where");
  expect(where["email-your-mp"]).toBe(FORMS["email-your-mp"].where);
  expect(Object.keys(where)).not.toContain("paper-signup");
  expect(Object.keys(where)).not.toContain("whatsapp-community");
});

it("takes every form named for a march as a march's sign-up, and no other", () => {
  expect(MARCH_FORMS).toEqual(["march-2026-11", "march-2027-04"]);
  expect(WHATSAPP_FORMS).toEqual(["whatsapp-community", "whatsapp-join"]);
});
