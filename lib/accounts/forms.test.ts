import { describe, expect, it } from "vitest";
import { categoriesFrom, emailSettingsFrom, permissionsFrom } from "./forms";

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

describe("categoriesFrom", () => {
  it("reads the categories ticked, in their order, and no others", () => {
    expect(
      categoriesFrom(form({ "category:press": "on", "category:letters": "on", "category:nonsense": "on" })),
    ).toEqual(["letters", "press"]);
    expect(categoriesFrom(form({}))).toEqual([]);
  });
});

describe("emailSettingsFrom", () => {
  it("reads each category's choice, leaving out those not sent, and throws on one that isn't a choice", () => {
    expect(emailSettingsFrom(form({ "email:letters": "everything", "email:press": "yours" }))).toEqual({
      letters: "everything",
      press: "yours",
    });
    expect(() => emailSettingsFrom(form({ "email:letters": "sometimes" }))).toThrow('"email:letters"');
    expect(() => emailSettingsFrom(form({ "email:letters": new Blob(["yours"]) }))).toThrow('"email:letters"');
  });
});
