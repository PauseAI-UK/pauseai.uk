import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import ToolGrid, { TOOLS } from "./ToolGrid";

describe("ToolGrid", () => {
  it("links to each tool", async () => {
    await render(<ToolGrid />);
    for (const tool of TOOLS) {
      const link = page.getByRole("link", { name: new RegExp(tool.title) });
      await expect.element(link).toHaveAttribute("href", tool.href);
      expect(link.element().textContent).toMatch(/Open →$/);
    }
  });

  it("doesn't send anyone to Catalyse, which PauseAI UK no longer uses", async () => {
    await render(<ToolGrid />);
    expect(document.querySelector('a[href*="catalyse"]')).toBeNull();
  });
});
