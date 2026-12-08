import { describe, expect, it } from "vitest";
import { emailedFrom, partsFrom, permissionsFrom } from "./forms";

function form(fields: Record<string, string | Blob>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

describe("permissionsFrom", () => {
  it("reads whose, lowercased, as typed, and which boxes are ticked", () => {
    expect(permissionsFrom(form({ email: " Jo@PauseAI.uk ", "permission:supporters": "on" }))).toEqual({
      email: "jo@pauseai.uk",
      permissions: ["supporters"],
    });
    expect(permissionsFrom(form({ email: "jo@pauseai.uk" }))).toEqual({ email: "jo@pauseai.uk", permissions: [] });
    expect(
      permissionsFrom(form({ email: "jo@pauseai.uk", "permission:admin": "on", "permission:root": "on" })),
    ).toEqual({
      email: "jo@pauseai.uk",
      permissions: ["admin"],
    });
    // Not an address, which is for saving it to refuse.
    expect(permissionsFrom(form({ email: " Nobody ", "permission:admin": "on" }))).toEqual({
      email: "nobody",
      permissions: ["admin"],
    });
  });
});

describe("partsFrom", () => {
  it("reads the parts ticked, in their order, and no others", () => {
    expect(
      partsFrom(form({ "part:outreach/press": "on", "part:politicians/mailings": "on", "part:nonsense": "on" })),
    ).toEqual(["politicians/mailings", "outreach/press"]);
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
