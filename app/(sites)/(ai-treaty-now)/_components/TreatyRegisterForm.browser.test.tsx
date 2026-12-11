import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { treatyFormCopy } from "@/lib/content/ai-treaty-now/march";
import TreatyRegisterForm, { stay } from "./TreatyRegisterForm";

describe("TreatyRegisterForm", () => {
  it("asks for a ZIP code, has no privacy line, and says registering isn't open, offering no Luma event", async () => {
    await render(<TreatyRegisterForm />);
    await expect.element(page.getByLabelText(/ZIP code/)).toBeVisible();
    expect(page.getByText(/privacy/i).query()).toBeNull();
    await page.getByLabelText("Full name").fill("Jane Smith");
    await page.getByLabelText("Email address").fill("jane.smith@example.com");
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(treatyFormCopy.failed);
    expect(page.getByRole("alert").getByRole("link").query()).toBeNull();
  });

  it("stays on the form, whatever the form says happened", () => {
    expect(stay()).toBeUndefined();
  });
});
