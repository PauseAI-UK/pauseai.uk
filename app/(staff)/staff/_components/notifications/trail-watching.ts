import { createElement, type ReactNode } from "react";
import Watching, { type Watch } from "./Watching";

/**
 * What a page puts at the right of its trail for `watch` (watchPlace in
 * lib/notifications/watchers.ts): Watching where a draft has it there, and nothing
 * otherwise, so the trail keeps no empty corner.
 */
export function trailWatching(watch: Watch | undefined): ReactNode {
  return watch && createElement(Watching, { watch });
}
