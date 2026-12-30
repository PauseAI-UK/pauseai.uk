import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import {
  freezeFormCopy,
  freezeMarchesWritten,
  freezeRegisteredCopy,
  freezeSignupWords,
} from "@/lib/content/freeze-signups";
import { marchPlaceNames } from "@/lib/content/march-places";
import type { PageCity } from "@/lib/events/march-places";
import type { MarchRegisterResult } from "@/lib/march-registration";
import FreezeChoice from "./FreezeChoice";
import { exampleCities, exampleCountries } from "./FreezeCityField.examples";
import { noCounts } from "./FreezeSignupForm.examples";
import { citiesPath, findFreezeCities, registerForFreezeMarch, registerPath } from "./freeze-routes";
import FreezeRegisterForm from "./FreezeRegisterForm";

/** The form, on the page of San Francisco's march, or the one in `own`, with the marches when they're written to be, and a few countries. */
const Form = ({
  own = "san-francisco",
  ...props
}: Omit<ComponentProps<typeof FreezeRegisterForm>, "marches" | "counts" | "countries"> & { own?: PageCity }) => (
  <FreezeChoice own={own}>
    <FreezeRegisterForm marches={freezeMarchesWritten} counts={noCounts} countries={exampleCountries} {...props} />
  </FreezeChoice>
);

async function fillIn(name = "Full name") {
  await page.getByLabelText(name).fill("Jane Smith");
  await page.getByLabelText("Email address").fill("jane.smith@example.com");
  await page.getByLabelText(/ZIP code/).fill("94103");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("FreezeRegisterForm", () => {
  it("asks for a ZIP code, with a tick for texts, and no spam check without a key", async () => {
    await render(<Form register={async () => ({ ok: true })} />);
    await expect.element(page.getByLabelText(/ZIP code/)).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).not.toBeChecked();
    expect(document.querySelector("[data-turnstile]")).toBeNull();
  });

  it("is past the spam check with a key", async () => {
    await render(<Form turnstileSiteKey="site" register={async () => ({ ok: true })} />);
    await expect.poll(() => document.querySelector("[data-turnstile]")).not.toBeNull();
  });

  it("says they're registered, with the address they gave, in the form's place, and moves focus there", async () => {
    const sent: unknown[] = [];
    await render(
      <Form
        register={async (id, input) => {
          sent.push([id, input]);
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
    expect(sent).toEqual([
      ["san-francisco", expect.objectContaining({ email: "jane.smith@example.com", postcode: "94103" })],
    ]);
  });

  it("says so in the words of the sign-up they made, for one that's for no march", async () => {
    await render(<Form register={async () => ({ ok: true })} />);
    await page.getByRole("radio", { name: marchPlaceNames.elsewhere }).click();
    const elsewhere = freezeSignupWords["elsewhere-us"];
    await fillIn(elsewhere.form.name);
    await page.getByRole("button", { name: elsewhere.form.submit }).click();
    await expect.element(page.getByText(elsewhere.done.title)).toBeVisible();
    await expect.element(page.getByText(elsewhere.done.detail("jane.smith@example.com"))).toBeVisible();
    expect(page.getByText(freezeRegisteredCopy.title).query()).toBeNull();
  });

  it("gives way to the page's own card for its own march, and says so in the sign-up's words for any other", async () => {
    const register = async (): Promise<MarchRegisterResult> => ({ ok: true });
    const afterOwn = ({ email }: { email: string }) => (
      <p tabIndex={-1} data-focus-first>
        Its own card, for {email}
      </p>
    );
    const shown = await render(<Form own="london" register={register} afterOwn={afterOwn} />);
    await page.getByLabelText("Full name").fill("Jane Smith");
    await page.getByLabelText("Email address").fill("jane.smith@example.com");
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByText("Its own card, for jane.smith@example.com")).toBeVisible();
    await shown.unmount();

    await render(<Form own="london" register={register} afterOwn={afterOwn} />);
    await page.getByRole("radio", { name: marchPlaceNames["san-francisco"] }).click();
    await fillIn();
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByText(freezeRegisteredCopy.detail("jane.smith@example.com"))).toBeVisible();
    expect(page.getByText(/Its own card/).query()).toBeNull();
  });

  it("says what's wrong and stays on the form, offering no Luma event, when the sign-up isn't taken", async () => {
    const answers: (MarchRegisterResult | Error)[] = [
      { ok: false, reason: "invalid", fields: { postcode: "unknown" } },
      new Error("offline"),
    ];
    await render(
      <Form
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

  it("sends the form to the sign-up's own route on the page's site, unless given what to send it", async () => {
    const fetch = vi.spyOn(window, "fetch").mockImplementation(async () => Response.json({ ok: true }));
    await render(<Form own="london" />);
    await page.getByRole("radio", { name: marchPlaceNames["san-francisco"] }).click();
    await fillIn();
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByText(freezeRegisteredCopy.title)).toBeVisible();
    expect(fetch).toHaveBeenCalledWith(
      "/api/march/register/san-francisco",
      expect.objectContaining({ method: "POST", body: expect.stringContaining("jane.smith@example.com") }),
    );

    expect(await registerForFreezeMarch("san-francisco", "elsewhere-gb", { name: "Jane Smith" })).toEqual({ ok: true });
    expect(fetch).toHaveBeenLastCalledWith(registerPath("san-francisco", window.location.pathname, "elsewhere-gb"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"Jane Smith"}',
    });
  });

  it("throws when the server errs, as there's no answer to give", async () => {
    vi.spyOn(window, "fetch").mockResolvedValue(new Response("Internal Server Error", { status: 500 }));
    await expect(registerForFreezeMarch("london", "london", {})).rejects.toThrow("/api/march/register answered 500");
  });

  it("asks the page's site's own route for a country's cities as someone types, and picks one of its answer", async () => {
    const fetch = vi
      .spyOn(window, "fetch")
      .mockImplementation(async () => Response.json({ cities: [exampleCities[0]] }));
    expect(await findFreezeCities("london", "DE", "ber lin")).toEqual([exampleCities[0]]);
    expect(fetch).toHaveBeenCalledWith("/api/march/cities?country=DE&q=ber+lin");
    expect(citiesPath("san-francisco", "/", "DE", "ber lin")).toBe("/cities?country=DE&q=ber+lin");
    expect(citiesPath("san-francisco", "/safeai-us", "FR", "é")).toBe("/safeai-us/cities?country=FR&q=%C3%A9");

    const sent: unknown[] = [];
    await render(
      <Form
        register={async (id, input) => {
          sent.push([id, input]);
          return { ok: true };
        }}
      />,
    );
    await page.getByRole("radio", { name: marchPlaceNames.elsewhere }).click();
    await page.getByRole("combobox", { name: "Country" }).click();
    await page.getByRole("option", { name: "Germany" }).click();
    const words = freezeSignupWords["elsewhere-world"];
    await page.getByLabelText(words.form.name).fill("Lena Meyer");
    await page.getByLabelText("Email address").fill("lena.meyer@example.com");
    await page.getByRole("combobox", { name: /city/ }).fill("ber");
    await page.getByRole("option", { name: /Berlin/ }).click();
    await page.getByRole("button", { name: words.form.submit }).click();
    await expect.element(page.getByText(words.done.title)).toBeVisible();
    expect(sent).toEqual([["elsewhere-world", expect.objectContaining({ country: "DE", city: exampleCities[0].id })]]);
  });

  it("finds each sign-up's route: the page's own march's at register, and the rest under it, beside March to Freeze AI's page, and in PauseAI UK's API", () => {
    expect(registerPath("san-francisco", "/", "san-francisco")).toBe("/register");
    expect(registerPath("san-francisco", "/safeai-us", "san-francisco")).toBe("/safeai-us/register");
    expect(registerPath("san-francisco", "/", "london")).toBe("/register/london");
    expect(registerPath("san-francisco", "/safeai-us", "elsewhere-gb")).toBe("/safeai-us/register/elsewhere-gb");
    expect(registerPath("london", "/march", "london")).toBe("/api/march/register");
    expect(registerPath("london", "/march", "elsewhere-world")).toBe("/api/march/register/elsewhere-world");
  });
});
