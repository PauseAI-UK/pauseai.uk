import { expect, it } from "vitest";
import { letterNamed, OPEN_LETTERS } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { OPEN_LETTER_FORMS } from "@/lib/supporters/forms";
import { atUniversity, checkSigning, NAME_LENGTH, NO_COLLEGE, type SigningInput } from "./open-letters";

const letter = OPEN_LETTERS.cambridge;
const jane: SigningInput = {
  name: "  Jane \n Smith ",
  email: " JS123@Cam.ac.uk ",
  college: "Newnham",
  role: "undergraduate",
  showName: true,
  consent: false,
  utmSource: "",
  turnstileToken: "",
};

it("has a letter for each open letter form", () => {
  expect(Object.values(OPEN_LETTERS).map(({ form }) => form)).toEqual(OPEN_LETTER_FORMS);
});

it("finds a letter by its name, and none for a name that's no letter's", () => {
  expect(letterNamed("cambridge")).toBe(letter);
  expect(letterNamed("toString")).toBeUndefined();
});

it.each([
  ["js123@cam.ac.uk", true],
  ["js123@trin.cam.ac.uk", true],
  ["jane@cantab.net", true],
  ["js123@cantab.ac.uk", true],
  ["jane@notcam.ac.uk", false],
  ["jane@cam.ac.uk.example.com", false],
  ["jane@example.com", false],
])("takes only the University's addresses: %s", (email, can) => {
  expect(atUniversity(letter, email)).toBe(can);
});

it("takes each university's addresses on its own letter alone", () => {
  expect(atUniversity(OPEN_LETTERS.oxford, "jane.smith@balliol.ox.ac.uk")).toBe(true);
  expect(atUniversity(OPEN_LETTERS.oxford, "js123@cam.ac.uk")).toBe(false);
  expect(atUniversity(letter, "jane.smith@balliol.ox.ac.uk")).toBe(false);
});

it("tidies what it keeps", () => {
  const request = { name: "Jane Smith", email: "js123@cam.ac.uk", college: "Newnham", role: "undergraduate" };
  expect(checkSigning(letter, jane)).toEqual({
    request: { ...request, showName: true, consent: false, utmSource: null },
  });
  expect(checkSigning(letter, { ...jane, college: NO_COLLEGE, utmSource: "poster" })).toMatchObject({
    request: { college: null, utmSource: "poster" },
  });
});

it("takes a tag off an address, so one inbox signs once", () => {
  expect(checkSigning(letter, { ...jane, email: "js123+two@cam.ac.uk" })).toMatchObject({
    request: { email: "js123@cam.ac.uk" },
  });
});

it("says what's wrong with each field", () => {
  expect(checkSigning(letter, { ...jane, name: " ", email: "", college: "", role: "" })).toEqual({
    faults: { name: "wrong", email: "wrong", college: "wrong", role: "wrong" },
  });
  expect(checkSigning(letter, { ...jane, name: "x".repeat(NAME_LENGTH + 1), email: "jane" })).toEqual({
    faults: { name: "wrong", email: "wrong" },
  });
  expect(checkSigning(letter, { ...jane, email: "jane@example.com", college: "Balliol" })).toEqual({
    faults: { email: "wrong", college: "wrong" },
  });
  // Two addresses in one, the second the University's.
  expect(checkSigning(letter, { ...jane, email: "a@example.com,js123@cam.ac.uk" })).toEqual({
    faults: { email: "wrong" },
  });
});

it("names the university in what search engines and shared links show", () => {
  expect(copy.meta.title("Cambridge")).toContain("Cambridge");
  expect(copy.meta.description("Cambridge")).toContain("Cambridge");
});

it("counts one person and several", () => {
  expect(copy.signed(1)).not.toBe(copy.signed(2));
  expect(copy.signatories.others(1)).toContain("1 other");
});
