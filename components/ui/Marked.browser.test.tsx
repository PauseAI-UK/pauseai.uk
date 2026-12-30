import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { unmarked } from "@/lib/marked";
import Marked from "./Marked";

const WORDS = "Under **Basic auth credentials** on [your server](server), give `postmark` to {who}.";

describe("Marked", () => {
  it("shows what's between ** in bold, what's between backticks as code, each part as drawn, and the rest as written", async () => {
    const { container } = await render(
      <p>
        <Marked
          words={WORDS}
          parts={{ server: (words) => <a href="https://example.org/">{words}</a>, who: () => <em>Jane Smith</em> }}
        />
      </p>,
    );
    expect(container.querySelector("strong")?.textContent).toBe("Basic auth credentials");
    expect(container.querySelector("code")?.textContent).toBe("postmark");
    expect(container.querySelector("a")?.textContent).toBe("your server");
    expect(container.querySelector("em")?.textContent).toBe("Jane Smith");
    expect(container.textContent).toBe(unmarked(WORDS, { who: "Jane Smith" }));
  });

  it("refuses words with a part nothing draws", () => {
    expect(() => Marked({ words: WORDS })).toThrow("named server");
  });
});
