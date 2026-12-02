import { describe, expect, it } from "vitest";
import { headerName, mailbox } from "./mailbox";

describe("headerName", () => {
  it("removes what could break out of a header's quotes", () => {
    expect(headerName(' Jane "J" <Smith>\r\nBcc: x\\ ')).toBe("Jane J SmithBcc: x");
  });
});

describe("mailbox", () => {
  it("quotes a name, so a comma in it isn't read as a second address", () => {
    expect(mailbox("Smith, Jane", "jane.smith@example.com")).toBe('"Smith, Jane" <jane.smith@example.com>');
  });

  it("is the address alone without a name, or with one that's nothing once made safe", () => {
    expect(mailbox(null, "jane.smith@example.com")).toBe("jane.smith@example.com");
    expect(mailbox(undefined, "jane.smith@example.com")).toBe("jane.smith@example.com");
    expect(mailbox(' "" ', "jane.smith@example.com")).toBe("jane.smith@example.com");
  });
});
