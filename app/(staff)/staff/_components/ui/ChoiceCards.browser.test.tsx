import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { ChoiceCardsExample } from "./ChoiceCards.gallery.client";

describe("ChoiceCards' example in the gallery", () => {
  it("names each by its name, describes it by what it means, and picks one", async () => {
    await render(<ChoiceCardsExample />);
    const once = page.getByRole("radio", { name: "Once" });
    await expect.element(page.getByRole("radio", { name: "Rolling" })).toBeChecked();
    await expect.element(once).toHaveAccessibleDescription("To everyone the filters find, at one time.");
    await once.click();
    await expect.element(once).toBeChecked();
  });
});
