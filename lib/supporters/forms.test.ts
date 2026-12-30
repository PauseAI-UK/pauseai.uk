import { expect, it } from "vitest";
import { FORM_NAMES, FORMS, MARCH_FORMS, MARCH_INTEREST_FORMS, WHATSAPP_FORMS, formOf, formWords } from "./forms";

it("gives one phrase of every form by the form's name", () => {
  const names = formWords("name");
  expect(Object.keys(names)).toEqual(FORM_NAMES);
  expect(names["march-freeze"]).toBe(FORMS["march-freeze"].name);
  expect(formWords("from")["paper-signup"]).toBe(FORMS["paper-signup"].from);
});

it("leaves out of a phrase's list the forms without it", () => {
  // Where they ticked the box is only for a form with a box that takes an email.
  const where = formWords("where");
  expect(where["email-your-mp"]).toBe(FORMS["email-your-mp"].where);
  expect(Object.keys(where)).not.toContain("paper-signup");
  expect(Object.keys(where)).not.toContain("whatsapp-community");
});

it("takes as a march's sign-up each form whose own entry says it's one, whatever it's called: not the one for no march yet", () => {
  expect(MARCH_FORMS).toEqual(["march-2026-11", "march-2027-04", "march-2027-02", "march-freeze"]);
  expect(FORM_NAMES.filter((form) => FORMS[form].march)).toEqual(MARCH_FORMS);
  expect(MARCH_INTEREST_FORMS).toEqual(["march-interest", "march-interest-city"]);
  for (const form of MARCH_INTEREST_FORMS) expect(FORMS[form].march).toBe(false);
  expect(WHATSAPP_FORMS).toEqual(["whatsapp-community", "whatsapp-join"]);
});

it("words a yes on each form in the form's own sentence, ending with when", () => {
  for (const form of FORM_NAMES) expect(FORMS[form].yes("16 Oct 2026")).toMatch(/\S 16 Oct 2026$/);
  // Someone let in from the waiting room asked to join; a member in an upload is only known to be there.
  expect(FORMS["whatsapp-join"].yes("28 Nov 2026")).not.toBe(FORMS["whatsapp-community"].yes("28 Nov 2026"));
  expect(FORMS["whatsapp-join"].yesToThem).not.toBe(FORMS["whatsapp-community"].yesToThem);
});

it("finds a form's phrases by an answer's source, and none for a source that's no form of ours", () => {
  expect(formOf("paper-signup")).toBe(FORMS["paper-signup"]);
  expect(formOf("luma")).toBeUndefined();
  expect(formOf(null)).toBeUndefined();
  // A name every object has isn't a form.
  expect(formOf("toString")).toBeUndefined();
});
