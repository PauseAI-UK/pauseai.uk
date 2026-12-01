import { describe, expect, it } from "vitest";
import { ACCOUNTS_LIST, accountsSearch } from "./list-search";

describe("accountsSearch", () => {
  it("keeps only the notice it knows", () => {
    expect(accountsSearch({ notice: "last-admin" }).notice).toBe("last-admin");
    expect(accountsSearch({ notice: "not-pauseai" }).notice).toBe("not-pauseai");
    expect(accountsSearch({ notice: "removed" }).notice).toBe("removed");
    expect(accountsSearch({ notice: "x" }).notice).toBe("");
    expect(accountsSearch({}).notice).toBe("");
  });

  it("reads the sort, by address if none's known, each in its natural direction", () => {
    expect(accountsSearch({}).sort).toEqual({ key: "email", dir: "asc" });
    expect(accountsSearch({ sort: "nonsense" }).sort).toEqual({ key: "email", dir: "asc" });
    expect(accountsSearch({ sort: "lastSeen" }).sort).toEqual({ key: "lastSeen", dir: "desc" });
    expect(accountsSearch({ sort: "lastSeen", dir: "asc" }).sort).toEqual({ key: "lastSeen", dir: "asc" });
    // A sort the page no longer offers is by address.
    expect(accountsSearch({ sort: "added" }).sort).toEqual({ key: "email", dir: "asc" });
  });
});

it("chooses nothing, and keeps only its sort", () => {
  expect(ACCOUNTS_LIST.choosing).toEqual([]);
  expect(ACCOUNTS_LIST.saved).toEqual(["sort", "dir"]);
});
