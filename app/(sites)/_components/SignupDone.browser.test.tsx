import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { m } from "./classes";
import MarchSignupFrame from "./MarchSignupFrame";
import SignupDone from "./SignupDone";

describe("SignupDone", () => {
  it("says they're registered and what happens next, where focus can land", async () => {
    await render(
      <MarchSignupFrame>
        <div className={m("share-panel")}>
          <SignupDone title="You’re registered">We’ll write to testy@example.org.</SignupDone>
        </div>
      </MarchSignupFrame>,
    );
    await expect.element(page.getByText("You’re registered")).toBeVisible();
    await expect.element(page.getByText("We’ll write to testy@example.org.")).toBeVisible();
    const note = page.getByText("You’re registered").element().closest<HTMLElement>("[data-focus-first]")!;
    expect(note.tabIndex).toBe(-1);
    // Alone in its card, it has no rule under it.
    expect(getComputedStyle(note).borderBottomWidth).toBe("0px");
  });

  it("has a rule under it when something follows it in its card", async () => {
    await render(
      <MarchSignupFrame>
        <div className={m("share-panel")}>
          <SignupDone title="You’re registered">We’ll write to testy@example.org.</SignupDone>
          <p>Double your impact</p>
        </div>
      </MarchSignupFrame>,
    );
    const note = page.getByText("You’re registered").element().closest<HTMLElement>("[data-focus-first]")!;
    expect(getComputedStyle(note).borderBottomWidth).toBe("1px");
  });
});
