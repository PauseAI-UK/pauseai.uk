import { describe, expect, it } from "vitest";
import { cookies, headers } from "next/headers";
import { workUnitAsyncStorage, type WorkUnitStore } from "next/dist/server/app-render/work-unit-async-storage.external";
import { whileBuiltAhead } from "@/tests/built-ahead";
import { apartFromBuiltPage } from "./built-page.server";

/** Reads the request in hand, if there is one, catching the error if there isn't. */
const readRequest = async () => {
  for (const read of [() => headers(), () => cookies()]) {
    try {
      await read();
    } catch {
      // Not in a request, or on a page built ahead of time.
    }
  }
};

describe("work apart from the page it's met on", () => {
  it("leaves a page built ahead of time as it was, where the same work done as part of it stops it being built", async () => {
    expect(await whileBuiltAhead(readRequest)).toEqual({ revalidate: 0, read: "cookies" });
    expect(await whileBuiltAhead(() => apartFromBuiltPage(readRequest))).toEqual({ revalidate: 60, read: undefined });
  });

  it("is done in the request there is, which it may read, or outside one", () => {
    const request = { type: "request", phase: "render" } as WorkUnitStore;
    const inHand = () => apartFromBuiltPage(() => workUnitAsyncStorage.getStore());
    expect(workUnitAsyncStorage.run(request, inHand)).toBe(request);
    expect(inHand()).toBeUndefined();
  });
});
