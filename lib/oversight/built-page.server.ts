import "server-only";
import { workAsyncStorage } from "next/dist/server/app-render/work-async-storage.external";
import { workUnitAsyncStorage } from "next/dist/server/app-render/work-unit-async-storage.external";

// Next builds some pages ahead of time, and builds them again in the
// background as what they show goes out of date. There's no request then,
// and work that asks for one, by its headers or cookies, or by an uncached
// fetch, tells Next that the page needs one: Next gives up on a page it had
// built ahead of time, with "Page changed from static to dynamic at
// runtime", even if the work catches the error. Next has no public way to
// ask which it's doing, so this reads the stores its own headers() does.

/**
 * Does `work` that isn't part of a page, such as keeping a problem met on
 * the way. While Next builds a page ahead of time, it's done as if outside
 * Next, where headers() and cookies() fail harmlessly and nothing it asks
 * for counts against the page. In a request, it's done as it is.
 */
export function apartFromBuiltPage<T>(work: () => T): T {
  const unit = workUnitAsyncStorage.getStore();
  if (!unit || unit.type === "request") return work();
  return workAsyncStorage.exit(() => workUnitAsyncStorage.exit(work));
}
