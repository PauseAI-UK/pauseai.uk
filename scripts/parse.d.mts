import type { CaseClause, Expression, ImportClause, SourceFile } from "typescript/ast";

export function parse(file: string, text: string): SourceFile;
export function repoPath(source: SourceFile): string;
export function isTypeImport(clause: ImportClause | undefined): boolean;
export function switchedOn(clause: CaseClause): Expression;
