import type { IncomingHttpHeaders, OutgoingHttpHeaders } from "node:http";
import type { NetworkInterfaceInfo } from "node:os";

export function servePorts(dir: string): { proxy: number; next: number };
export function parseArgs(args: string[]): { branch?: string; pr?: number; stop: boolean } | undefined;
export function worktreeOf(porcelain: string, branch: string): string | undefined;
export function networkAddress(interfaces?: NodeJS.Dict<NetworkInterfaceInfo[]>): string;
export function towardsNext(
  headers: IncomingHttpHeaders,
  local: string,
  as?: { header: string; host: string },
): OutgoingHttpHeaders;
export function organisationPort(proxy: number, nth: number): number;
export function followedFrom(location: string | undefined, build: string, own: string): string | undefined;
export function withoutSecure(cookies: string[] | undefined): string[] | undefined;
export const TURNSTILE_TEST_SITE_KEY: string;
export function servedEnv(env: Record<string, string | undefined>): Record<string, string | undefined>;
