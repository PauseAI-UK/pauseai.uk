import { workAsyncStorage, type WorkStore } from "next/dist/server/app-render/work-async-storage.external";
import { workUnitAsyncStorage, type WorkUnitStore } from "next/dist/server/app-render/work-unit-async-storage.external";

/**
 * Does `work` as Next does while it builds a page ahead of time, or again in
 * the background, to be kept for 60 seconds. Gives how long the page would
 * then be kept, and what it read of a request, if anything: reading one makes
 * that 0, and Next refuses a page that was built ahead of time and now can't be.
 */
export async function whileBuiltAhead(
  work: () => Promise<void>,
): Promise<{ revalidate: number; read: string | undefined }> {
  const page = { route: "/built-ahead" } as WorkStore;
  const unit = { type: "prerender-legacy", phase: "render", revalidate: 60 } as WorkUnitStore & { revalidate: number };
  await workAsyncStorage.run(page, () => workUnitAsyncStorage.run(unit, work));
  return { revalidate: unit.revalidate, read: page.dynamicUsageDescription };
}
