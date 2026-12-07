import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { insertSql, literal, sql } from "./build";
import { addNewRows, addRow, addRows, describeWithDatabase, useTestDatabase } from "./database";
import { addNewRowsTo, addRowsTo, addRowTo } from "./storyboard/rows";

it("writes each kind of value as an SQL literal", () => {
  expect(literal("letters", "status", "it's")).toBe("'it''s'");
  expect(literal("letters", "status", null)).toBe("NULL");
  expect(literal("letters", "notable_person_id", 4)).toBe("4");
  expect(literal("form_entries", "contact_consent", true)).toBe("true");
  expect(literal("form_entries", "contact_consent", false)).toBe("false");
  expect(literal("letters", "created_at", new Date("2026-12-01T10:00:00Z"))).toBe("'2026-12-01T10:00:00.000Z'");
  expect(literal("letters", "created_at", sql("now()"))).toBe("now()");
  expect(literal("audit_log", "details", { a: "it's" })).toBe(`'{"a":"it''s"}'::jsonb`);
  expect(literal("audit_log", "details", ["a"])).toBe(`'["a"]'::jsonb`);
  expect(literal("conferences", "nights", ["2027-02-26", null, 'a "b" \\c'])).toBe(
    `'{"2027-02-26",NULL,"a \\"b\\" \\\\c"}'`,
  );
  expect(literal("conferences", "nights", [new Date("2027-02-26T00:00:00Z")])).toBe(`'{"2027-02-26T00:00:00.000Z"}'`);
  expect(literal("letter_replies", "blob_key", Buffer.from([1, 255]))).toBe("'\\x01ff'::bytea");
});

it("fills what a row leaves out with its table's defaults, and the database's for a column another row names", () => {
  expect(insertSql("staff_accounts", [{ email: "a@pauseai.uk" }, { email: "b@pauseai.uk", added_by: "jo" }])).toBe(
    "INSERT INTO staff_accounts (added_by, email) VALUES ('test', 'a@pauseai.uk'), ('jo', 'b@pauseai.uk') RETURNING to_jsonb(staff_accounts.*) AS row",
  );
  expect(insertSql("supporters", [{}])).toBe(
    "INSERT INTO supporters DEFAULT VALUES RETURNING to_jsonb(supporters.*) AS row",
  );
  expect(() => insertSql("supporters", [{}, {}])).toThrow(/One row of supporters at a time/);
});

describeWithDatabase("adding rows", () => {
  useTestDatabase();

  it("adds rows through query(), and returns them as added", async () => {
    const event = await addRow("luma_events", { id: "evt-1" });
    expect(event).toMatchObject({ id: "evt-1", name: "An event", access: "manage" });
    const [jane, sam] = await addRows(
      "form_entries",
      { name: "Jane Smith", email: "jane@example.com" },
      { name: "Sam Jones", email: "sam@example.com", postcode: "SW1A 1AA" },
    );
    // A bigint comes back as a number; a column one row names and the other doesn't gets the database's default.
    expect(typeof jane.id).toBe("number");
    expect(jane).toMatchObject({ email: "jane@example.com", postcode: null });
    expect(sam).toMatchObject({ name: "Sam Jones", email: "sam@example.com", postcode: "SW1A 1AA" });
    expect(await query("SELECT count(*)::int AS n FROM form_entries")).toEqual([{ n: 2 }]);
    expect(await addRows("form_entries")).toEqual([]);
    // A row that clashes is left out, and the rest added.
    expect(await addNewRows("luma_events", { id: "evt-1" }, { id: "evt-2" })).toMatchObject([{ id: "evt-2" }]);
    expect(await addNewRows("luma_events")).toEqual([]);
  });

  it("adds rows through psql, for the storyboard", async () => {
    // This file's database, by name, as a flow's is.
    const [{ db }] = await query<{ db: string }>("SELECT current_database() AS db");
    const [person] = addRowsTo(db, "luma_people", { user_id: "usr-1", name: "Jane" });
    expect(person).toMatchObject({ user_id: "usr-1", email: "jane.smith@example.com", name: "Jane" });
    expect(addRowTo(db, "supporters", {})).toMatchObject({ id: expect.any(Number) });
    expect(addRowsTo(db, "luma_people")).toEqual([]);
    expect(addNewRowsTo(db, "luma_people", { user_id: "usr-1" }, { user_id: "usr-2" })).toMatchObject([
      { user_id: "usr-2" },
    ]);
    expect(addNewRowsTo(db, "luma_people")).toEqual([]);
  });
});
