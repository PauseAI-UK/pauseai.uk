import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { SKIP_DIRS } from "@/scripts/skip-dirs.mjs";
import { queryAsOwner } from "@/lib/server/db.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";

// Every row belongs to an organisation, and the site's queries see only
// their organisation's (docs/database.md, "Each organisation's
// rows"). These read
// Postgres's own catalogue of the schema the migrations make, so a new
// table fails until it has the column, its default and its policy, and the
// site's role can read it; and they fail on the site's code querying as the
// owner, whom the policies don't limit.

/** The tables that belong to no organisation: the list of them, and staff's accounts. */
const EVERY_ORGANISATIONS = ["organisations", "staff_accounts"];

/**
 * The tables whose rows can belong to no organisation, and so have no
 * default: an error from outside any organisation's work is every
 * organisation's.
 */
const MAY_BE_NOBODYS = ["errors_seen"];

/** The default that fills in the transaction's organisation, and PauseAI UK's with none set. */
const DEFAULT = "(COALESCE(NULLIF(current_setting('app.org'::text, true), ''::text), '1'::text))::smallint";

/** The organisation a policy limits a table's rows to. */
const OWN = "(org_id = (current_setting('app.org'::text))::smallint)";

/** One table, as the catalogue has it. */
type Table = {
  name: string;
  /** Whether it has an org_id, and whether it may be null. */
  column: "none" | "nullable" | "not null";
  default: string | null;
  /** Row-level security on, and on for its owner too. */
  limited: boolean;
  /** Each policy's USING and WITH CHECK. */
  policies: { using: string; check: string }[];
  /** Whether site_queries may read and write it. */
  granted: boolean;
};

/** What `table` lacks of an organisation's column, default and policy, or of the site's grants. */
function lacking(table: Table): string[] {
  const nobodys = MAY_BE_NOBODYS.includes(table.name);
  const own = nobodys ? `((org_id IS NULL) OR ${OWN})` : OWN;
  const lacks = [
    !table.granted && "site_queries' rights",
    EVERY_ORGANISATIONS.includes(table.name)
      ? table.column !== "none" && "no org_id, as it's every organisation's"
      : [
          table.column !== (nobodys ? "nullable" : "not null") && "org_id",
          table.default !== (nobodys ? null : DEFAULT) && "org_id's default",
          !table.limited && "row-level security, forced",
          !(
            table.policies.length === 1 && table.policies.every(({ using, check }) => using === own && check === own)
          ) && "the policy own_organisation",
        ],
  ].flat();
  return lacks.filter((lack): lack is string => typeof lack === "string").map((lack) => `${table.name}: ${lack}`);
}

/** Every table of the public schema, as the catalogue has it. */
async function tables(): Promise<Table[]> {
  return queryAsOwner<Table>(
    `SELECT c.relname AS name,
       CASE WHEN a.attnum IS NULL THEN 'none' WHEN a.attnotnull THEN 'not null' ELSE 'nullable' END AS column,
       pg_get_expr(d.adbin, d.adrelid) AS default,
       c.relrowsecurity AND c.relforcerowsecurity AS limited,
       coalesce((SELECT json_agg(json_build_object('using', pg_get_expr(p.polqual, p.polrelid),
                                                   'check', pg_get_expr(p.polwithcheck, p.polrelid)))
                 FROM pg_policy p WHERE p.polrelid = c.oid), '[]') AS policies,
       has_table_privilege('site_queries', c.oid, 'SELECT, INSERT, UPDATE, DELETE') AS granted
     FROM pg_class c
     JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
     LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'org_id' AND NOT a.attisdropped
     LEFT JOIN pg_attrdef d ON d.adrelid = c.oid AND d.adnum = a.attnum
     WHERE c.relkind IN ('r', 'p')
     ORDER BY c.relname`,
  );
}

describeWithDatabase("the database's organisations", () => {
  useTestDatabase();

  it("give every table but the three an org_id, its default and its policy, and the site's role its rights", async () => {
    const all = await tables();
    expect(all.flatMap(lacking)).toEqual([]);
    expect(EVERY_ORGANISATIONS.filter((name) => !all.some((table) => table.name === name))).toEqual([]);
  });

  it("read every view as the site's role, so it keeps to one organisation's rows as its tables do, or limits it itself", async () => {
    expect(
      await queryAsOwner(
        `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'public'
         WHERE c.relkind = 'v' AND NOT coalesce('security_invoker=true' = ANY (c.reloptions), false)
           AND pg_get_viewdef(c.oid) NOT LIKE '%org_id = (current_setting(''app.org''::text))::smallint%'`,
      ),
    ).toEqual([]);
  });

  it("keep every materialised view from the site's role, which reads each through a view that limits it", async () => {
    expect(
      await queryAsOwner(
        `SELECT matviewname FROM pg_matviews
         WHERE schemaname = 'public' AND has_table_privilege('site_queries', format('%I.%I', schemaname, matviewname), 'SELECT')`,
      ),
    ).toEqual([]);
    expect(await queryAsOwner("SELECT count(*)::int AS n FROM pg_matviews WHERE schemaname = 'public'")).toEqual([
      { n: 1 },
    ]);
  });
});

describe("what a table lacks", () => {
  const good: Table = {
    name: "supporters",
    column: "not null",
    default: DEFAULT,
    limited: true,
    policies: [{ using: OWN, check: OWN }],
    granted: true,
  };

  it("is nothing for a table like every other, an error's, or one that's every organisation's", () => {
    expect(lacking(good)).toEqual([]);
    const own = `((org_id IS NULL) OR ${OWN})`;
    expect(
      lacking({
        ...good,
        name: "errors_seen",
        column: "nullable",
        default: null,
        policies: [{ using: own, check: own }],
      }),
    ).toEqual([]);
    expect(
      lacking({ name: "staff_accounts", column: "none", default: null, limited: false, policies: [], granted: true }),
    ).toEqual([]);
  });

  it("names each thing a new table, or a changed one, is missing", () => {
    expect(
      lacking({ name: "new_table", column: "none", default: null, limited: false, policies: [], granted: false }),
    ).toEqual([
      "new_table: site_queries' rights",
      "new_table: org_id",
      "new_table: org_id's default",
      "new_table: row-level security, forced",
      "new_table: the policy own_organisation",
    ]);
    expect(lacking({ ...good, policies: [{ using: OWN, check: "true" }] })).toEqual([
      "supporters: the policy own_organisation",
    ]);
    expect(lacking({ ...good, policies: [...good.policies, { using: "true", check: "true" }] })).toEqual([
      "supporters: the policy own_organisation",
    ]);
    expect(lacking({ ...good, name: "staff_accounts" })).toEqual([
      "staff_accounts: no org_id, as it's every organisation's",
    ]);
  });
});

/** Every .ts, .tsx and .mjs file under `dir`, by its path from the repo's root. */
function codeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return SKIP_DIRS.has(entry.name) ? [] : codeFiles(path);
    return /\.(tsx?|mjs)$/.test(entry.name) ? [relative(process.cwd(), path)] : [];
  });
}

/** Whether a file may query as the owner: a test, the tests' helpers, or a script. */
const mayQueryAsOwner = (file: string) =>
  /\.test\.tsx?$/.test(file) || /^(tests|scripts)\//.test(file) || file === "lib/server/db.server.ts";

describe("querying as the owner", () => {
  it("is only for tests and scripts", () => {
    const using = codeFiles(process.cwd()).filter(
      (file) => !mayQueryAsOwner(file) && /\bqueryAsOwner\b/.test(readFileSync(file, "utf8")),
    );
    expect(using).toEqual([]);
  });

  it("would spot it in the site's code", () => {
    expect(mayQueryAsOwner("lib/supporters/records.server.ts")).toBe(false);
    expect(mayQueryAsOwner("app/(staff)/staff/page.tsx")).toBe(false);
    expect(mayQueryAsOwner("lib/supporters/records.server.test.ts")).toBe(true);
    expect(mayQueryAsOwner("scripts/link-supporters.mjs")).toBe(true);
  });
});
