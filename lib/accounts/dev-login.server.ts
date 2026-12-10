import "server-only";
import { config } from "@/lib/server/config.server";
import { currentOrganisation } from "@/lib/server/organisation.server";
import { listStaffAccounts } from "./staff-accounts.server";
import { isStaffEmail, type Permission } from "./permissions";
import { accountsCopy } from "./copy";

/** A pauseai.uk address with no account yet, to see someone's first login. */
export const NOBODY = "nobody@pauseai.uk";

/**
 * One address the dev login offers, and what it is: which shared inbox, if
 * it's one; and what its account can open, or none for no account yet.
 */
export type DevLoginChoice = { email: string; role?: string; permissions?: Permission[] };

/**
 * The shared inboxes a person may log in as, to see the site as they do:
 * the letters inbox (LETTERS_INBOX) and the policy team's (POLICY_INBOX),
 * where they're at one of `domains`, the organisation's staff domains, as
 * only those can log in; each with what it is.
 */
function sharedInboxes(domains: readonly string[]): { email: string; role: string }[] {
  const copy = accountsCopy.devLogin;
  return [
    { email: config.lettersInbox, role: copy.lettersInbox },
    { email: config.policyInbox, role: copy.policyInbox },
  ].flatMap(({ email, role }) => (email && isStaffEmail(email, domains) ? [{ email, role }] : []));
}

/**
 * The addresses the dev login offers, in a fixture build: every account,
 * the shared inboxes saying which they are, then, until each has one, the
 * shared inboxes and an address with no account yet. Undefined anywhere
 * else, where there's no dev login.
 */
export async function devLoginAccounts(): Promise<DevLoginChoice[] | undefined> {
  if (!config.fixtures) return undefined;
  const shared = sharedInboxes((await currentOrganisation()).staffDomains);
  const roleOf = (email: string) => shared.find((inbox) => inbox.email === email)?.role;
  const accounts: DevLoginChoice[] = (await listStaffAccounts()).map(({ email, permissions }) => ({
    email,
    role: roleOf(email),
    permissions,
  }));
  const missing: DevLoginChoice[] = [...shared, { email: NOBODY, role: undefined }].filter(
    (choice) => !accounts.some((account) => account.email === choice.email),
  );
  return [...accounts, ...missing];
}
