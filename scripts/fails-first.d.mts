type Report = {
  testResults: { message?: string; assertionResults: { status: string; fullName: string }[] }[];
};
export function parseArgs(args: string[]): { file: string; pattern?: string; base?: string } | undefined;
export function verdict(report: Report, base: string): { ok: boolean; words: string };
