import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { freezeFormCopy, freezeRegisteredCopy } from "@/lib/content/safeai-us/march";
import type { MarchRegisterResult } from "@/lib/march-registration";
import FreezeRegisterForm, { registerForFreezeMarch, registerPath } from "./FreezeRegisterForm";

async function fillIn() {
  await page.getByLabelText("Full name").fill("Jane Smith");
  await page.getByLabelText("Email address").fill("jane.smith@example.com");
  await page.getByLabelText("ZIP code").fill("94103");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("FreezeRegisterForm", () => {
  it("asks for a ZIP code and no city, with a tick for texts, no privacy line and no spam check without a key", async () => {
    await render(<FreezeRegisterForm register={async () => ({ ok: true })} />);
    await expect.element(page.getByLabelText("ZIP code")).toBeVisible();
    expect(page.getByLabelText(/City/).query()).toBeNull();
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).not.toBeChecked();
    expect(page.getByText(/privacy/i).query()).toBeNull();
    expect(document.querySelector("[data-turnstile]")).toBeNull();
  });

  it("is past the spam check with a key", async () => {
    await render(<FreezeRegisterForm turnstileSiteKey="site" register={async () => ({ ok: true })} />);
    await expect.poll(() => document.querySelector("[data-turnstile]")).not.toBeNull();
  });

  it("says they're registered, with the address they gave, in the form's place, and moves focus there", async () => {
    const sent: unknown[] = [];
    await render(
      <FreezeRegisterForm
        register={async (input) => {
          sent.push(input);
          return { ok: true };
        }}
      />,
    );
    await fillIn();
    const formHeight = page.getByRole("button", { name: "Register" }).element().closest("form")!.offsetHeight;
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByText(freezeRegisteredCopy.title)).toBeVisible();
    // The note keeps the room the form had, blank below it, so the page under it doesn't move.
    const card = page
      .getByText(freezeRegisteredCopy.title)
      .element()
      .closest<HTMLElement>("[tabindex]")!.parentElement!;
    expect(card.parentElement!.offsetHeight).toBe(formHeight);
    expect(card.offsetHeight).toBeLessThan(formHeight);
    await expect.element(page.getByText(freezeRegisteredCopy.detail("jane.smith@example.com"))).toBeVisible();
    expect(page.getByRole("button", { name: "Register" }).query()).toBeNull();
    const note = page.getByText(freezeRegisteredCopy.title).element().closest<HTMLElement>("[tabindex]")!;
    await expect.poll(() => document.activeElement).toBe(note);
    // Large, as it's all its card says.
    expect(parseFloat(getComputedStyle(page.getByText(freezeRegisteredCopy.title).element()).fontSize)).toBeGreaterThan(
      22,
    );
    expect(sent).toEqual([expect.objectContaining({ email: "jane.smith@example.com", postcode: "94103" })]);
  });

  it("says what's wrong and stays on the form, offering no Luma event, when the sign-up isn't taken", async () => {
    const answers: (MarchRegisterResult | Error)[] = [
      { ok: false, reason: "invalid", fields: { postcode: "unknown" } },
      new Error("offline"),
    ];
    await render(
      <FreezeRegisterForm
        register={async () => {
          const answer = answers.shift()!;
          if (answer instanceof Error) throw answer;
          return answer;
        }}
      />,
    );
    await fillIn();
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(freezeFormCopy.wrong.postcode.unknown);
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(freezeFormCopy.failed);
    expect(page.getByRole("alert").getByRole("link").query()).toBeNull();
  });

  it("sends the form to the march's own route, beside its page", async () => {
    const fetch = vi.spyOn(window, "fetch").mockResolvedValue(Response.json({ ok: true }));
    expect(await registerForFreezeMarch({ name: "Jane Smith" })).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith(registerPath(window.location.pathname), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"Jane Smith"}',
    });
  });

  it("finds the route at /register where the page is at the top, and under its folder elsewhere", () => {
    expect(registerPath("/")).toBe("/register");
    expect(registerPath("/safeai-us")).toBe("/safeai-us/register");
  });
});
