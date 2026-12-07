import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  columnsSource,
  COLUMNS_FILE,
  COLUMNS_HEADER,
  currentColumns,
  currentSchema,
  HEADER,
  normaliseSchema,
  PG_DUMP_MAJOR,
  pgDumpMajor,
  SCHEMA_FILE,
  tsType,
} from "@/scripts/db-schema.mjs";
import { describeWithDatabase, MAKES_DATABASES } from "@/tests/database";

describe("normaliseSchema", () => {
  it("drops what differs between runs and machines, and starts with the header", () => {
    const dump = [
      "--",
      "-- PostgreSQL database dump",
      "--",
      "",
      "\\restrict abc123",
      "",
      "-- Dumped from database version 18.6",
      "-- Dumped by pg_dump version 18.6",
      "",
      "",
      "",
      "CREATE TABLE public.t (id int);",
      "\\unrestrict abc123",
      "",
    ].join("\n");
    expect(normaliseSchema(dump)).toBe(`${HEADER}\nCREATE TABLE public.t (id int);\n`);
  });
});

// Locally, a pg_dump other than 18 would word the schema differently, so the
// check is skipped with this note. CI installs 18, and never skips it.
const rightPgDump = pgDumpMajor() === PG_DUMP_MAJOR;

describeWithDatabase("netlify/database/schema.sql", () => {
  it.skipIf(!rightPgDump && !process.env.CI)(
    `matches the migrations (if this fails, run \`npm run db:schema\` and commit the file; needs pg_dump ${PG_DUMP_MAJOR})`,
    MAKES_DATABASES,
    () => {
      expect(currentSchema(), "schema.sql is out of date: run `npm run db:schema` and commit it").toBe(
        readFileSync(SCHEMA_FILE, "utf8"),
      );
    },
  );
});

describe("columnsSource", () => {
  it("types each table's columns as an INSERT takes them, leaving out generated ones", () => {
    const column = { table: "t", nullable: false, defaulted: false, generated: false, udt: "" };
    expect(
      columnsSource([
        { ...column, column: "id", dataType: "bigint", defaulted: true },
        { ...column, column: "name", dataType: "text" },
        { ...column, column: "note", dataType: "text", nullable: true },
        { ...column, column: "details", dataType: "jsonb" },
        { ...column, column: "search", dataType: "tsvector", generated: true },
      ]),
    ).toBe(
      `${COLUMNS_HEADER}\n/** Each table's columns, as an INSERT takes them: one it may leave out is optional. */\nexport type Insert = {\n  t: {\n    id?: number;\n    name: string;\n    note?: string | null;\n    details: unknown;\n  };\n};\n\n/** Each table's json and jsonb columns, whose values are written as JSON rather than as an array. */\nexport const JSON_COLUMNS: Partial<Record<keyof Insert, readonly string[]>> = {\n  t: ["details"],\n};\n`,
    );
  });

  it("types each kind of column", () => {
    expect(tsType("integer", "int4")).toBe("number");
    expect(tsType("numeric", "numeric")).toBe("number");
    expect(tsType("boolean", "bool")).toBe("boolean");
    expect(tsType("jsonb", "jsonb")).toBe("unknown");
    expect(tsType("bytea", "bytea")).toBe("Buffer");
    expect(tsType("timestamp with time zone", "timestamptz")).toBe("string | Date");
    expect(tsType("date", "date")).toBe("string | Date");
    expect(tsType("USER-DEFINED", "citext")).toBe("string");
    expect(tsType("ARRAY", "_text")).toBe("string[]");
    expect(tsType("ARRAY", "_date")).toBe("(string | Date)[]");
    expect(tsType("ARRAY", "_int8")).toBe("number[]");
  });
});

describeWithDatabase("tests/columns.generated.ts", () => {
  it("matches the migrations (if this fails, run `npm run db:schema` and commit the file)", MAKES_DATABASES, () => {
    expect(currentColumns(), "columns.generated.ts is out of date: run `npm run db:schema` and commit it").toBe(
      readFileSync(COLUMNS_FILE, "utf8"),
    );
  });
});
