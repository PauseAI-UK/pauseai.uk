import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import FreezeNotFound from "./not-found";

describe("FreezeNotFound", () => {
  it("says there's nothing there, with a way back to the march at the root of its site", async () => {
    await render(<FreezeNotFound />);
    await expect.element(page.getByRole("heading", { level: 1, name: /Page not found/ })).toBeVisible();
    await expect.element(page.getByRole("link", { name: /Go to the march/ })).toHaveAttribute("href", "/");
  });
});
