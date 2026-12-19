import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import {
  freezeFormCopy,
  freezeLozengeNames,
  freezeRegisteredCopy,
  freezeSignupWords,
  freezeMarchesWritten,
} from "@/lib/content/safeai-us/march";
import type { MarchRegisterResult } from "@/lib/march-registration";
import FreezeChoice from "./FreezeChoice";
import { exampleCities, exampleCountries } from "./FreezeCityField.examples";
import { noCounts } from "./FreezeSignupForm.examples";
import FreezeRegisterForm, {
  citiesPath,
  findFreezeCities,
  registerForFreezeMarch,
  registerPath,
} from "./FreezeRegisterForm";

/**
 * The form, in its band, under a screen and more of page, in the page's choice of where to march, which it reads,
 * with each march when it's written to be, and a few countries.
 */
const Form = (props: Omit<ComponentProps<typeof FreezeRegisterForm>, "marches" | "counts" | "countries">) => (
  <FreezeChoice>
    <div style={{ height: "150vh" }} />
    <section>
      <FreezeRegisterForm marches={freezeMarchesWritten} counts={noCounts} countries={exampleCountries} {...props} />
    </section>
  </FreezeChoice>
);

async function fillIn(name = "Full name") {
  await page.getByLabelText(name).fill("Jane Smith");
  await page.getByLabelText("Email address").fill("jane.smith@example.com");
  await page.getByLabelText(/ZIP code/).fill("94103");
}

afterEach(() => {
  vi.restoreAllMocks();
  history.replaceState(null, "", window.location.pathname);
  window.scrollTo({ top: 0, behavior: "instant" });
});

describe("FreezeRegisterForm", () => {
  it("asks for a ZIP code, with a tick for texts, and no spam check without a key", async () => {
    await render(<Form register={async () => ({ ok: true })} />);
    await expect.element(page.getByLabelText(/ZIP code/)).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).not.toBeChecked();
    expect(document.querySelector("[data-turnstile]")).toBeNull();
  });

  it("opens the page at its band, at once, with room above it for the bar over the page", async () => {
    await render(<Form register={async () => ({ ok: true })} />);
    await expect.element(page.getByLabelText(/ZIP code/)).toBeInTheDocument();
    const band = document.querySelector("section")!;
    expect(Math.round(band.getBoundingClientRect().top)).toBe(
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop),
    );
  });

  it("leaves the page where its address points", async () => {
    history.replaceState(null, "", "#why");
    await render(<Form register={async () => ({ ok: true })} />);
    await expect.element(page.getByLabelText(/ZIP code/)).toBeInTheDocument();
    expect(window.scrollY).toBe(0);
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
    await page.getByRole("radio", { name: freezeLozengeNames.elsewhere }).click();
    const elsewhere = freezeSignupWords["elsewhere-us"];
    await fillIn(elsewhere.form.name);
    await page.getByRole("button", { name: elsewhere.form.submit }).click();
    await expect.element(page.getByText(elsewhere.done.title)).toBeVisible();
    await expect.element(page.getByText(elsewhere.done.detail("jane.smith@example.com"))).toBeVisible();
    expect(page.getByText(freezeRegisteredCopy.title).query()).toBeNull();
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

  it("sends the form to the sign-up's own route, beside its page", async () => {
    const fetch = vi.spyOn(window, "fetch").mockResolvedValue(Response.json({ ok: true }));
    expect(await registerForFreezeMarch("london", { name: "Jane Smith" })).toEqual({ ok: true });
    expect(fetch).toHaveBeenCalledWith(registerPath(window.location.pathname, "london"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"Jane Smith"}',
    });
  });

  it("asks the site's own route, beside its page, for a country's cities as someone types, and picks one of its answer", async () => {
    const fetch = vi
      .spyOn(window, "fetch")
      .mockImplementation(async () => Response.json({ cities: [exampleCities[0]] }));
    expect(await findFreezeCities("DE", "ber lin")).toEqual([exampleCities[0]]);
    expect(fetch).toHaveBeenCalledWith(citiesPath(window.location.pathname, "DE", "ber lin"));
    expect(citiesPath("/", "DE", "ber lin")).toBe("/cities?country=DE&q=ber+lin");
    expect(citiesPath("/safeai-us", "FR", "é")).toBe("/safeai-us/cities?country=FR&q=%C3%A9");

    const sent: unknown[] = [];
    await render(
      <Form
        register={async (id, input) => {
          sent.push([id, input]);
          return { ok: true };
        }}
      />,
    );
    await page.getByRole("radio", { name: freezeLozengeNames.elsewhere }).click();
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

  it("finds San Francisco's route at /register where the page is at the top, and under its folder elsewhere, and the others' under it", () => {
    expect(registerPath("/", "san-francisco")).toBe("/register");
    expect(registerPath("/safeai-us", "san-francisco")).toBe("/safeai-us/register");
    expect(registerPath("/", "london")).toBe("/register/london");
    expect(registerPath("/safeai-us", "elsewhere-gb")).toBe("/safeai-us/register/elsewhere-gb");
  });
});
