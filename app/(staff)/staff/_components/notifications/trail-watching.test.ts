import { expect, it } from "vitest";
import Watching from "./Watching";
import { trailWatching } from "./trail-watching";

it("puts Watching in a draft's trail, and nothing where the band has it", () => {
  const watch = {
    watchers: [],
    you: "jo@pauseai.uk",
    name: "id" as const,
    value: 1,
    action: async () => ({ ok: true as const }),
  };
  expect(trailWatching(watch)).toMatchObject({ type: Watching, props: { watch } });
  expect(trailWatching(undefined)).toBeUndefined();
});
