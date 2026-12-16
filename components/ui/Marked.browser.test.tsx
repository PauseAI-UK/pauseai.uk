import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import Marked, { unmarked } from "./Marked";

const WORDS = "Under **Basic auth credentials**, give `postmark` as the username.";

describe("Marked", () => {
  it("shows what's between ** in bold, what's between backticks as code, and the rest as written", async () => {
    const { container } = await render(
      <p>
        <Marked words={WORDS} />
      </p>,
    );
    expect(container.querySelector("strong")?.textContent).toBe("Basic auth credentials");
    expect(container.querySelector("code")?.textContent).toBe("postmark");
    expect(container.textContent).toBe(unmarked(WORDS));
    expect(unmarked(WORDS)).toBe("Under Basic auth credentials, give postmark as the username.");
  });
});
