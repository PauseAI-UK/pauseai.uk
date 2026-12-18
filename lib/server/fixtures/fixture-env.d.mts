export const TEST_MP_EMAIL: string;
export const LETTERS_INBOX: string;
export const FIXTURE_NOW: string;
export const FLOW_DATABASE_COOKIE: string;
export const FLOW_DATABASE_PREFIX: string;
export function fixtureEnv(options: {
  outboxDir: string;
  origin?: string;
  origins?: Record<string, string>;
}): Record<string, string>;
export function loopbackOrigins(origin: string): Record<string, string>;
export const FIXTURE_HOST_HEADER: "x-fixture-host";
export const FIXTURE_HOSTS: string[];
export const CHECKOUT_HEADER: string;
export const TREE_HEADER: string;
