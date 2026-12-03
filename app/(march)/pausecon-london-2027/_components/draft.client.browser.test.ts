import { afterEach, describe, expect, it, vi } from "vitest";
import { clearSignUpDraft, readSignUpDraft, saveSignUpDraft, type SignUpDraft } from "./draft.client";

const KEY = "pausecon-london-2027-sign-up";

const draft: SignUpDraft = {
  days: ["saturday", "lobby"],
  bed: "no",
  uk: "yes",
  adult: "",
  conduct: true,
  march: false,
  consent: true,
  typed: {
    name: "Ali Khan",
    email: "ali@example.com",
    phone: "",
    postcode: "",
    address: "",
    access: "",
    involved: "",
    concerned: "",
    why: "",
  },
};

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe("the sign-up form's draft", () => {
  it("is kept in the tab, read back as it was, and removed", () => {
    expect(readSignUpDraft()).toBeNull();
    saveSignUpDraft(draft);
    expect(readSignUpDraft()).toEqual(draft);
    clearSignUpDraft();
    expect(readSignUpDraft()).toBeNull();
  });

  it("ignores anything else kept under its name", () => {
    sessionStorage.setItem(KEY, "not json");
    expect(readSignUpDraft()).toBeNull();
    sessionStorage.setItem(KEY, JSON.stringify({ days: "saturday", typed: {} }));
    expect(readSignUpDraft()).toBeNull();
    sessionStorage.setItem(KEY, JSON.stringify({ days: [] }));
    expect(readSignUpDraft()).toBeNull();
  });

  it("carries on in a browser that won't store anything", () => {
    const refuse = () => {
      throw new Error("storage is off");
    };
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);
    expect(() => saveSignUpDraft(draft)).not.toThrow();
    expect(() => clearSignUpDraft()).not.toThrow();
    expect(readSignUpDraft()).toBeNull();
  });
});
