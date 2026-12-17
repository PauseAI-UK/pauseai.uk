import { afterEach, expect, it, vi } from "vitest";
import { within } from "./deadlines.server";
import { deadline } from "./time-left.server";

afterEach(() => {
  vi.useRealTimers();
});

it("has no deadline outside any work that set one", () => {
  expect(deadline()).toBeUndefined();
});

it("keeps the work's deadline across awaits, and the sooner of two, one within the other", async () => {
  vi.useFakeTimers({ now: 0 });
  await within(25_000, async () => {
    await Promise.resolve();
    expect(deadline()).toBe(25_000);
    await within(10_000, async () => expect(deadline()).toBe(10_000));
    await within(60_000, async () => expect(deadline()).toBe(25_000));
  });
  expect(deadline()).toBeUndefined();
});
