import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { treatyFormCopy } from "@/lib/content/treaty-march";
import TreatyRegisterForm, { stay } from "./TreatyRegisterForm";

describe("TreatyRegisterForm", () => {
  it("asks for a ZIP code, and says registering isn't open, offering no Luma event", async () => {
    await render(<TreatyRegisterForm />);
    await expect.element(page.getByLabelText(/ZIP code/)).toBeVisible();
    await expect.element(page.getByText(treatyFormCopy.privacy)).toBeVisible();
    expect(page.getByText(treatyFormCopy.privacy).element().closest("p")!.querySelector("a")).toBeNull();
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
