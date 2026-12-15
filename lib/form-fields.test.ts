import { describe, expect, it } from "vitest";
import { emailWrong, lineWrong, nameWrong } from "./form-fields";

describe("a visitors' form's fields", () => {
  it("takes a line up to its length, with no control characters", () => {
    expect(lineWrong("", 5)).toBe("missing");
    expect(lineWrong("12345", 5)).toBeUndefined();
    expect(lineWrong("123456", 5)).toBe("check");
    expect(lineWrong("1\t2", 5)).toBe("check");
  });

  it("takes a name of up to 100 characters on one line, as it goes in an email's From line", () => {
    expect(nameWrong("Jane Smith")).toBeUndefined();
    expect(nameWrong("J".repeat(100))).toBeUndefined();
    expect(nameWrong("J".repeat(101))).toBe("check");
    expect(nameWrong("Jane\nBcc: someone@example.com")).toBe("check");
    expect(nameWrong("")).toBe("missing");
  });

  it("takes an email address that looks like one, up to the length SMTP allows", () => {
    expect(emailWrong("jane.smith@example.com")).toBeUndefined();
    expect(emailWrong("")).toBe("missing");
    expect(emailWrong("jane")).toBe("invalid");
    expect(emailWrong(`${"j".repeat(243)}@example.com`)).toBe("invalid");
    expect(emailWrong("jane\u0000@example.com")).toBe("invalid");
  });
});
