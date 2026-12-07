import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { FLOW_DATABASE_COOKIE, FLOW_DATABASE_PREFIX } from "@/lib/server/fixtures/fixture-env.mjs";

// In a fixture build (DATA_FIXTURES=1), the storyboard gives each flow its
// own database and names it in a cookie: db.server.ts queries it, and the fakes
// that keep what they're sent (outside-fetch.server.ts) keep a set for each.
// Apart from db.server.ts, so a binding can ask without importing the database.

const FLOW_DATABASE = new RegExp(`^${FLOW_DATABASE_PREFIX}\\w+$`);

/** The database named for work that may outlast its request (inFlowDatabase), "" for none. */
const named = new AsyncLocalStorage<string>();

/**
 * The database this request's storyboard cookie names, if it's one a flow
 * may use; inside inFlowDatabase(), the one named as it began.
 */
export async function flowDatabase(): Promise<string | undefined> {
  const pinned = named.getStore();
  if (pinned !== undefined) return pinned || undefined;
  try {
    const { cookies } = await import("next/headers");
    const value = (await cookies()).get(FLOW_DATABASE_COOKIE)?.value;
    return value && FLOW_DATABASE.test(value) ? value : undefined;
  } catch {
    // Outside a request: a unit test, or the build.
    return undefined;
  }
}

/** The database a Cookie header names, if it's one a flow may use. */
function namedByCookie(cookie: string | string[] | undefined): string | undefined {
  for (const pair of [cookie ?? []].flat().join(";").split(";")) {
    const [name, ...value] = pair.trim().split("=");
    if (name === FLOW_DATABASE_COOKIE && FLOW_DATABASE.test(value.join("="))) return value.join("=");
  }
  return undefined;
}

/**
 * Runs `work` with the flow's database named once, as it begins, so all of
 * it reaches the same one: work that goes on after its response, such as
 * keeping an error, can find the request's cookies gone partway. Given the
 * request's headers, it's the database their cookie names: Next calls
 * onRequestError outside the request's scope, where cookies() fails.
 */
export async function inFlowDatabase<T>(
  work: () => Promise<T>,
  request?: { headers: NodeJS.Dict<string | string[]> },
): Promise<T> {
  const database = request ? namedByCookie(request.headers.cookie) : await flowDatabase();
  return named.run(database ?? "", work);
}
