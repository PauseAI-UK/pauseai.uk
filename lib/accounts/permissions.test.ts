import { describe, expect, it } from "vitest";
import { held, heldSql, isPermission } from "./permissions";

describe("permissions", () => {
  it("knows the two permissions", () => {
    expect(isPermission("admin")).toBe(true);
    expect(isPermission("supporters")).toBe(true);
    expect(isPermission("root")).toBe(false);
  });

  it("gives an admin every permission, and anyone else those they were given", () => {
    expect(held(["admin"])).toEqual(["admin", "supporters"]);
    expect(held(["supporters"])).toEqual(["supporters"]);
    expect(held([])).toEqual([]);
    expect(heldSql("a.permissions")).toBe(
      "CASE WHEN 'admin' = ANY(a.permissions) THEN ARRAY['admin', 'supporters'] ELSE a.permissions END",
    );
  });
});
