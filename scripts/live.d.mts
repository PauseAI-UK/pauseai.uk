type Deploy = { commit_ref: string; state: string; published_at: string | null };
type Standing = { state: "live" | "skipped" | "failed" | "waiting"; since?: string; why?: string };
export function parseArgs(args: string[]): { of: string; wait: boolean } | undefined;
export function ignoreCommand(text: string): string;
export function standing(args: {
  commit: string;
  deploys: Deploy[];
  live: Pick<Deploy, "commit_ref">;
  contains: (a: string, b: string) => boolean;
  skips: (from: string, to: string) => boolean;
}): Standing;
export function describe(name: string, standing: Standing): string;
