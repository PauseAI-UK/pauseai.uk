import { describe, expect, it } from "vitest";
import { addedFrom, emailedFrom, partsFrom, permissionsFrom } from "./forms";

function form(fields: Record<string, string | Blob>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("permissionsFrom", () => {
  it("reads which sections and parts are ticked, in the tree's order, and no others", () => {
    expect(
      permissionsFrom(
        form({
          email: "jo@pauseai.uk",
          "permission:outreach/press": "on",
          "permission:supporters": "on",
          "permission:root": "on",
        }),
      ),
    ).toEqual(["supporters", "outreach/press"]);
    expect(permissionsFrom(form({ email: "jo@pauseai.uk" }))).toEqual([]);
  });
});

describe("addedFrom", () => {
  it("reads the address typed, lowercased, which may be nothing, or not an address", () => {
    expect(addedFrom(form({ email: " Jo@PauseAI.uk " }))).toBe("jo@pauseai.uk");
    expect(addedFrom(form({ email: " Nobody " }))).toBe("nobody");
    expect(addedFrom(form({}))).toBe("");
  });
});

describe("partsFrom", () => {
  it("reads the sections and parts ticked, in their order, and no others", () => {
    expect(
      partsFrom(
        form({
          "part:outreach/press": "on",
          "part:outreach": "on",
          "part:politicians/mailings": "on",
          "part:nonsense": "on",
        }),
      ),
    ).toEqual(["politicians/mailings", "outreach", "outreach/press"]);
    expect(partsFrom(form({}))).toEqual([]);
  });
});

describe("emailedFrom", () => {
  it("reads the parts ticked to be emailed, in their order, and no others", () => {
    expect(
      emailedFrom(form({ "email:outreach/press": "on", "email:politicians/mailings": "on", "email:nonsense": "on" })),
    ).toEqual(["politicians/mailings", "outreach/press"]);
    expect(emailedFrom(form({ "part:outreach/press": "on" }))).toEqual([]);
  });
});
