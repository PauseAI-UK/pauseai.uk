import { describe, expect, it } from "vitest";
import { filledFormPath, formFillIn } from "./form-fill";

describe("filledFormPath", () => {
  it("puts each of what it's given after the #", () => {
    expect(
      filledFormPath("/campaigns/ban-superintelligence", {
        name: "Jane Smith",
        postcode: "M1 1AE",
        address: "1 Example Street",
      }),
    ).toBe("/campaigns/ban-superintelligence#name=Jane+Smith&postcode=M1+1AE&address=1+Example+Street");
  });

  it("leaves out what's empty, and the # with nothing to follow it", () => {
    expect(filledFormPath("/campaigns/x", { name: "Jane Smith", postcode: "", address: undefined })).toBe(
      "/campaigns/x#name=Jane+Smith",
    );
    expect(filledFormPath("/campaigns/x", {})).toBe("/campaigns/x");
  });
});

describe("formFillIn", () => {
  it("reads back what filledFormPath wrote", () => {
    const fill = { name: "Jane Smith", postcode: "M1 1AE", address: "1 Example Street & Co" };
    const path = filledFormPath("/campaigns/x", fill);
    expect(formFillIn(path.slice(path.indexOf("#")))).toEqual(fill);
  });

  it("gives empty for what's missing, and nothing for a # with none of it", () => {
    expect(formFillIn("#postcode=M1+1AE")).toEqual({ name: "", postcode: "M1 1AE", address: "" });
    expect(formFillIn("#address=1+High+Street")).toEqual({ name: "", postcode: "", address: "1 High Street" });
    expect(formFillIn("#other=1")).toBeUndefined();
    expect(formFillIn("")).toBeUndefined();
  });
});
