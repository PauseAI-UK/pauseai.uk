import { expect, it } from "vitest";
import { conferencesCopy } from "./copy";

it("titles a conference's form with its name", () => {
  expect(conferencesCopy.conferenceForm.editTitle("PauseCon 2027")).toContain("“PauseCon 2027”");
});
