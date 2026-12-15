import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import MarchSignups, { useSignups } from "./MarchSignups";
import { SIGNUPS_REFRESH_MS } from "./signups";

/** Says the count it's given, as each piece of the page that shows it. */
function Shows({ name }: { name: string }) {
  return <p>{`${name}: ${useSignups() ?? "none"}`}</p>;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Answers every fetch with a count of `count`, keeping each address asked in the list it gives back. */
function answerCount(count: number): string[] {
  const asked: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (address: string) => {
      asked.push(address);
      return Response.json({ count });
    }),
  );
  return asked;
}

/** Renders the count from `signups`, kept up to date `beside` the page, and waits for one refresh. */
async function refreshed(beside?: string) {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  await render(
    <MarchSignups signups={1234} beside={beside}>
      <Shows name="hero" />
    </MarchSignups>,
  );
  await vi.advanceTimersByTimeAsync(SIGNUPS_REFRESH_MS);
}

describe("MarchSignups", () => {
  it("gives everything in it the same count, kept up to date", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const load = vi.fn(async () => 1240);
    await render(
      <MarchSignups signups={1234} load={load}>
        <Shows name="hero" />
        <Shows name="form" />
      </MarchSignups>,
    );
    await expect.element(page.getByText("hero: 1234")).toBeVisible();
    await expect.element(page.getByText("form: 1234")).toBeVisible();

    await vi.advanceTimersByTimeAsync(SIGNUPS_REFRESH_MS);
    await expect.element(page.getByText("hero: 1240")).toBeVisible();
    await expect.element(page.getByText("form: 1240")).toBeVisible();
    // One ask for the whole page, not one for each piece.
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("gives none outside one", async () => {
    await render(<Shows name="hero" />);
    await expect.element(page.getByText("hero: none")).toBeVisible();
  });

  it("asks the UK march's route for the count, unless told otherwise", async () => {
    const asked = answerCount(1250);
    await refreshed();
    await expect.element(page.getByText("hero: 1250")).toBeVisible();
    expect(asked).toEqual(["/api/march/signups"]);
  });

  it("asks the route beside the page for the count, for another march", async () => {
    const asked = answerCount(320);
    await refreshed("signups");
    await expect.element(page.getByText("hero: 320")).toBeVisible();
    expect(asked).toEqual([`${window.location.pathname === "/" ? "" : window.location.pathname}/signups`]);
  });
});
