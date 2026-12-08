import { describe, expect, it } from "vitest";
import { filledFormPath, formFillIn } from "./form-fill";

const JANE = { name: "Jane Smith", address: "1 Example Street", postcode: "M1 1AE", email: "jane.smith@example.com" };

describe("filledFormPath", () => {
  it("puts every field after the #", () => {
    expect(filledFormPath("/campaigns/ban-superintelligence", JANE)).toBe(
      "/campaigns/ban-superintelligence#name=Jane+Smith&address=1+Example+Street&postcode=M1+1AE&email=jane.smith%40example.com",
    );
  });

  it("leaves out what's empty, and the # with nothing to follow it", () => {
    expect(filledFormPath("/campaigns/x", { name: "Jane Smith", address: "", postcode: "", email: "" })).toBe(
      "/campaigns/x#name=Jane+Smith",
    );
    expect(filledFormPath("/campaigns/x", { name: "", address: "", postcode: "", email: "" })).toBe("/campaigns/x");
  });
});

describe("formFillIn", () => {
  it("reads back what filledFormPath wrote", () => {
    const fill = { ...JANE, address: "1 Example Street & Co" };
    const path = filledFormPath("/campaigns/x", fill);
    expect(formFillIn(path.slice(path.indexOf("#")))).toEqual(fill);
  });

  it("gives empty for what's missing, and nothing for a # with none of it", () => {
    expect(formFillIn("#postcode=M1+1AE")).toEqual({ name: "", address: "", postcode: "M1 1AE", email: "" });
    expect(formFillIn("#email=jane%40example.com")).toEqual({
      name: "",
      address: "",
      postcode: "",
      email: "jane@example.com",
    });
    expect(formFillIn("#other=1")).toBeUndefined();
    expect(formFillIn("")).toBeUndefined();
  });
});
