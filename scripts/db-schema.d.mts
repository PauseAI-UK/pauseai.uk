export const SCHEMA_FILE: string;
export const PG_DUMP_MAJOR: number;
export function pgDumpMajor(): number | undefined;
export function normaliseSchema(dump: string): string;
export function currentSchema(): string;
export const HEADER: string;
export const COLUMNS_FILE: string;
export const COLUMNS_HEADER: string;
export function tsType(dataType: string, udt: string): string;
export function columnsSource(
  rows: {
    table: string;
    column: string;
    dataType: string;
    udt: string;
    nullable: boolean;
    defaulted: boolean;
    generated: boolean;
  }[],
): string;
export function currentColumns(): string;
