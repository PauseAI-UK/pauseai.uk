#!/usr/bin/env node
// Writes netlify/database/schema.sql: the whole database schema as the
// migrations leave it, for reading and for reviewing changes. A PR adding a
// migration then shows both the migration and what it does to the schema.
// netlify/database/schema.test.ts fails while the file is out of date.
//
// It first writes netlify/database/migrations.txt, the list of every
// migration (scripts/migration-order.mjs), which needs no database.
//
//   npm run db:schema
//
// It applies every migration to a throwaway database (on TEST_DATABASE_URL's
// server, or the local one), dumps its schema with pg_dump, and drops it;
// then does the same to write each table's columns as
// tests/columns.generated.ts, for the tests' builders (tests/build.ts).
// Use pg_dump 18, as production and CI do: other versions word it slightly
// differently.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dropDatabase, freshDatabase } from "./fresh-database.mjs";
import { LIST, writeList } from "./migration-order.mjs";

export const SCHEMA_FILE = fileURLToPath(new URL("../netlify/database/schema.sql", import.meta.url));

/** What schema.sql says about itself, at the top. */
export const HEADER = `-- The database schema, as the migrations in netlify/database/migrations/
-- leave it. Generated, for reference only: nothing runs this file, and
-- Netlify applies only the migrations.
--
-- Don't edit it by hand. To change the schema, add a migration, then run
--   npm run db:schema
-- and commit this file with the migration, so the PR shows both. That
-- applies every migration to a throwaway database and dumps its schema with
-- pg_dump 18. netlify/database/schema.test.ts fails while this file is out
-- of date.
`;

/** The pg_dump major version that writes schema.sql. */
export const PG_DUMP_MAJOR = 18;

/** The installed pg_dump's major version, or undefined if there's none. */
export function pgDumpMajor() {
  try {
    return Number(execFileSync("pg_dump", ["--version"], { encoding: "utf8" }).match(/(\d+)\.\d+/)?.[1]);
  } catch {
    return undefined;
  }
}

/**
 * pg_dump's output without what changes from run to run or machine to
 * machine: the version comments, and the \restrict lines with their random
 * key. Its own "PostgreSQL database dump" banner gives way to HEADER, and
 * blank lines are squeezed to keep the file tidy.
 */
export function normaliseSchema(dump) {
  return `${HEADER}\n${dump
    .replace(/^--\n-- PostgreSQL database dump\n--\n/, "")
    .split("\n")
    .filter((line) => !/^-- Dumped (from|by) /.test(line) && !/^\\(un)?restrict /.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()}\n`;
}

export const COLUMNS_FILE = fileURLToPath(new URL("../tests/columns.generated.ts", import.meta.url));

/** What columns.generated.ts says about itself, at the top. */
export const COLUMNS_HEADER = `// Each table's columns, as an INSERT takes them, from the schema the
// migrations leave. Generated: don't edit it by hand. \`npm run db:schema\`
// writes it with schema.sql, and netlify/database/schema.test.ts fails while
// it's out of date. The tests' builders (tests/build.ts) type their rows by it.
`;

/**
 * A column's type in TypeScript, as a query's parameter takes it, from
 * information_schema's `dataType` and, for an array or a type of an
 * extension's, its `udt` name.
 */
export function tsType(dataType, udt) {
  if (dataType === "ARRAY") {
    const element = tsType(ELEMENT_TYPES[udt.slice(1)] ?? "text", udt.slice(1));
    return element.includes("|") ? `(${element})[]` : `${element}[]`;
  }
  if (["smallint", "integer", "bigint", "numeric", "real", "double precision"].includes(dataType)) return "number";
  if (dataType === "boolean") return "boolean";
  if (dataType === "json" || dataType === "jsonb") return "unknown";
  if (dataType === "bytea") return "Buffer";
  if (dataType.startsWith("timestamp") || dataType === "date") return "string | Date";
  return "string";
}

/** The information_schema type of an array's element, by its udt name. */
const ELEMENT_TYPES = {
  int2: "smallint",
  int4: "integer",
  int8: "bigint",
  date: "date",
  timestamptz: "timestamp",
  bool: "boolean",
};

/**
 * columns.generated.ts from `rows`, each a table's column in order: its
 * table, name, type (tsType), whether it may be null, and whether the
 * database fills it when an INSERT leaves it out. A generated column, which
 * an INSERT can't set, is left out.
 */
export function columnsSource(rows) {
  const tables = new Map();
  for (const row of rows) {
    if (row.generated) continue;
    const optional = row.nullable || row.defaulted;
    const type = `${tsType(row.dataType, row.udt)}${row.nullable ? " | null" : ""}`;
    tables.set(row.table, [...(tables.get(row.table) ?? []), `    ${row.column}${optional ? "?" : ""}: ${type};`]);
  }
  const body = [...tables].map(([table, columns]) => `  ${table}: {\n${columns.join("\n")}\n  };`).join("\n");
  const json = new Map();
  for (const row of rows)
    if (!row.generated && (row.dataType === "json" || row.dataType === "jsonb"))
      json.set(row.table, [...(json.get(row.table) ?? []), `"${row.column}"`]);
  const jsonBody = [...json].map(([table, columns]) => `  ${table}: [${columns.join(", ")}],`).join("\n");
  return `${COLUMNS_HEADER}\n/** Each table's columns, as an INSERT takes them: one it may leave out is optional. */\nexport type Insert = {\n${body}\n};\n\n/** Each table's json and jsonb columns, whose values are written as JSON rather than as an array. */\nexport const JSON_COLUMNS: Partial<Record<keyof Insert, readonly string[]>> = {\n${jsonBody}\n};\n`;
}

/** Each table's columns in database `url`, in order, as columnsSource takes them. */
function columnsOf(url) {
  const out = execFileSync(
    "psql",
    [
      url,
      "-At",
      "-F",
      "\t",
      "-c",
      `SELECT c.table_name, c.column_name, c.data_type, c.udt_name, c.is_nullable = 'YES',
         c.column_default IS NOT NULL OR c.is_identity = 'YES', c.is_generated = 'ALWAYS'
       FROM information_schema.columns c JOIN information_schema.tables t
         ON t.table_schema = c.table_schema AND t.table_name = c.table_name AND t.table_type = 'BASE TABLE'
       WHERE c.table_schema = 'public' ORDER BY c.table_name, c.ordinal_position`,
    ],
    { encoding: "utf8" },
  );
  return out
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [table, column, dataType, udt, nullable, defaulted, generated] = line.split("\t");
      return {
        table,
        column,
        dataType,
        udt,
        nullable: nullable === "t",
        defaulted: defaulted === "t",
        generated: generated === "t",
      };
    });
}

/** Runs `read` on a throwaway database with every migration applied, then drops it. */
function withMigrated(read) {
  const name = `schema_${process.pid}`;
  try {
    return read(freshDatabase(name));
  } finally {
    dropDatabase(name);
  }
}

/** The schema every migration produces, as schema.sql holds it. */
export function currentSchema() {
  return withMigrated((url) =>
    normaliseSchema(
      execFileSync("pg_dump", ["--schema-only", "--no-owner", "--no-privileges", "-d", url], { encoding: "utf8" }),
    ),
  );
}

/** The columns every migration produces, as columns.generated.ts holds them. */
export function currentColumns() {
  return withMigrated((url) => columnsSource(columnsOf(url)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeList(fileURLToPath(new URL("..", import.meta.url)));
  console.log(`Wrote ${LIST}`);
  const major = pgDumpMajor();
  if (major !== PG_DUMP_MAJOR) {
    console.error(`pg_dump ${PG_DUMP_MAJOR} is needed, to match production; this is ${major ?? "not installed"}.`);
    process.exit(1);
  }
  writeFileSync(SCHEMA_FILE, currentSchema());
  console.log(`Wrote ${SCHEMA_FILE}`);
  writeFileSync(COLUMNS_FILE, currentColumns());
  console.log(`Wrote ${COLUMNS_FILE}`);
}
