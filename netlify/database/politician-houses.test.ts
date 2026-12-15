import { expect, it } from "vitest";
import { HOUSES, houseDefinition } from "@/lib/politician-houses";
import { queryAsOwner } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";

// The schema says three things of a politician's house that
// lib/politician-houses.ts says too, each written out in SQL, as a CHECK or
// an index can't read TypeScript: which houses share a body, in the index
// that keeps a body's ID to one politician; which have a body at all, in
// the CHECK on who can have such an ID; and whose members a postcode finds,
// in the index the MP lookup uses. Each is worked out here for every house
// and compared, so a house added to one and not the other fails here. (That
// the column allows exactly the houses is checked with the other CHECKs
// that list a column's values, in check-constraints.test.ts.)

/** What an expression over a politician's row is for each house, given the row's other columns as SQL. */
async function byHouse<T>(expression: string, columns: string): Promise<Map<string, T>> {
  const rows = await queryAsOwner<{ house: string; value: T }>(
    `SELECT house, (${expression}) AS value FROM (SELECT unnest($1::text[]) AS house, ${columns}) politicians`,
    [[...HOUSES]],
  );
  return new Map(rows.map((row) => [row.house, row.value]));
}

describeWithDatabase("the schema's own words for the houses", () => {
  useTestDatabase();

  it("keeps a body's ID to one politician among the body's houses, and no others", async () => {
    const [{ definition }] = await queryAsOwner<{ definition: string }>(
      "SELECT pg_get_indexdef('politicians_official_id_key'::regclass) AS definition",
    );
    const expression = /\(\(\s*(CASE[\s\S]*?END)\)/.exec(definition)?.[1];
    expect(expression, definition).toBeDefined();
    const keys = await byHouse<string>(expression!, "1 AS official_id");
    const withBody = HOUSES.filter((house) => houseDefinition(house).body !== null);
    for (const one of withBody) {
      for (const other of withBody) {
        expect(keys.get(one) === keys.get(other), `${one} and ${other}`).toBe(
          houseDefinition(one).body === houseDefinition(other).body,
        );
      }
    }
  });

  it("lets a politician have a body's ID only in a house that has a body", async () => {
    const [{ definition }] = await queryAsOwner<{ definition: string }>(
      `SELECT pg_get_constraintdef(oid) AS definition FROM pg_constraint
       WHERE conname = 'politicians_official_id' AND conrelid = 'politicians'::regclass`,
    );
    const allowed = await byHouse<boolean>(definition.replace(/^CHECK\s*/, ""), "1 AS official_id, false AS is_test");
    for (const house of HOUSES) {
      expect(allowed.get(house), house).toBe(houseDefinition(house).body !== null);
    }
  });

  it("keeps the index the MP lookup uses for the houses a postcode finds a member of", async () => {
    const [{ predicate }] = await queryAsOwner<{ predicate: string }>(
      `SELECT pg_get_expr(indpred, indrelid) AS predicate FROM pg_index
       WHERE indexrelid = 'politicians_commons_constituency'::regclass`,
    );
    const indexed = await byHouse<boolean>(predicate, "1 AS official_id");
    for (const house of HOUSES) expect(indexed.get(house), house).toBe(houseDefinition(house).byPostcode);
  });
});
