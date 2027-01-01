// Rows in a flow's database, as tests/build.ts makes them, through psql.
import { runSql } from "@/scripts/fresh-database.mjs";
import { emailSendSql, insertSql, type Added, type EmailSendRow, type Row, type Table } from "../build";

/** Adds a row of `table` to flow database `database` (tests/build.ts), and returns it as added. */
export function addRowTo<T extends Table>(database: string, table: T, row: Row<T>): Added<T> {
  return addRowsTo(database, table, row)[0];
}

/** Adds rows of `table` to flow database `database`, as addRowTo does, and returns them as added, in order: none for none. */
export function addRowsTo<T extends Table>(database: string, table: T, ...rows: Row<T>[]): Added<T>[] {
  if (rows.length === 0) return [];
  return runSql(database, insertSql(table, rows)).map((line) => JSON.parse(line) as Added<T>);
}

/** Adds an email's send to flow database `database` (tests/build.ts, emailSendSql), and returns its row of sends. */
export function addEmailSendTo(database: string, row: EmailSendRow): Added<"sends"> {
  return JSON.parse(runSql(database, emailSendSql(row))[0]) as Added<"sends">;
}

/** Adds the rows of `table` to flow database `database` that don't clash with one already there, and returns those added. */
export function addNewRowsTo<T extends Table>(database: string, table: T, ...rows: Row<T>[]): Added<T>[] {
  if (rows.length === 0) return [];
  return runSql(database, insertSql(table, rows, true)).map((line) => JSON.parse(line) as Added<T>);
}
