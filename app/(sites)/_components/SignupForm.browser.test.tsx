import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import type { TurnstileApi } from "@/components/ui/Turnstile";
import { treatyFormCopy, treatyMarch } from "@/lib/content/ai-treaty-now/march";
import { marchFormAsks, marchFormCopy } from "@/lib/content/march-form";
import { spamCheckCopy } from "@/lib/content/spam-check";
import { march } from "@/lib/content/pauseai-uk/march";
import { marchSignupCopy } from "@/lib/content/pauseai-uk/march-signup";
import type { MarchRegisterResult } from "@/lib/march-registration";
import SignupForm from "./SignupForm";

/** The form, still, with nothing listening for it to move on, offering the next march's Luma event. */
const formProps = {
  signups: null,
  onRegistered: () => {},
  motion: "still" as const,
  onLeft: () => {},
  copy: marchFormCopy,
  lumaUrl: march.lumaUrl,
  privacyHref: "/privacy",
  asks: marchFormAsks,
};

/** The form as the March for an AI Treaty has it: a ZIP code it must have, no city, and a tick for texts. */
const treatyProps = {
  ...formProps,
  copy: treatyFormCopy,
  lumaUrl: "",
  privacyHref: null,
  asks: treatyMarch.signup.asks,
};

/** How many times the stand-in for Turnstile has handed over a token. */
let checks = 0;

/** A stand-in for Turnstile's script that hands over `token` as each widget is drawn. */
function fakeTurnstile(token: string) {
  (window as Window & { turnstile?: TurnstileApi }).turnstile = {
    render: (_element, options) => {
      (options.callback as (token: string) => void)(token);
      checks++;
      return "fake";
    },
    remove: () => {},
  };
}

async function fillIn() {
  await page.getByLabelText("Full name").fill("Testy McTestface");
  await page.getByLabelText("Email address").fill(" testy@example.org ");
}

type GtagWindow = Window & { gtag?: (...args: unknown[]) => void };

let gtagCalls: unknown[][] = [];

/** The events the form has sent to GA through gtag, each as track() was given it. */
const pushed = () => gtagCalls.map(([, event, params]) => ({ event, ...(params as object) }));

beforeEach(() => {
  gtagCalls = [];
  (window as GtagWindow).gtag = (...args) => gtagCalls.push(args);
});

afterEach(() => {
  delete (window as GtagWindow).gtag;
  delete (window as Window & { turnstile?: TurnstileApi }).turnstile;
  checks = 0;
});

describe("SignupForm", () => {
  it("sends the box ticked, and the utm_source of the link they came by", async () => {
    const sent: unknown[] = [];
    window.history.replaceState(null, "", "?utm_source=nl");
    try {
      await render(
        <SignupForm
          {...formProps}
          register={async (input) => {
            sent.push(input);
            return { ok: true };
          }}
        />,
      );
      await fillIn();
      await page.getByRole("checkbox").click();
      await page.getByRole("button", { name: "Register" }).click();
      await expect.poll(() => sent).toEqual([expect.objectContaining({ consent: true, utmSource: "nl" })]);
    } finally {
      window.history.replaceState(null, "", window.location.pathname);
    }
  });

  it("sends what was filled in, then tells GA and moves on", async () => {
    const onRegistered = vi.fn();
    const sent: unknown[] = [];
    let finish: (result: MarchRegisterResult) => void = () => {};
    await render(
      <SignupForm
        {...formProps}
        onRegistered={onRegistered}
        register={(input) => {
          sent.push(input);
          return new Promise((done) => (finish = done));
        }}
      />,
    );
    await fillIn();
    await page.getByLabelText(/Phone/).fill("07700 900000");
    await page.getByLabelText(/City/).fill("London");
    await page.getByLabelText(/Postcode/).fill("SW1A 0AA");
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("button", { name: "Registering…" })).toBeDisabled();
    expect(sent).toEqual([
      {
        name: "Testy McTestface",
        email: "testy@example.org",
        phone: "07700 900000",
        city: "London",
        postcode: "SW1A 0AA",
        consent: false,
        utmSource: "",
        website: "",
        turnstileToken: "",
      },
    ]);
    expect(pushed()).toEqual([]);
    finish({ ok: true });
    await expect.poll(() => onRegistered.mock.calls.length).toBe(1);
    expect(pushed()).toEqual([{ event: "march_signup" }]);
  });

  it("says what to fix in the name or email, and stays", async () => {
    await render(
      <SignupForm
        {...formProps}
        register={async () => ({
          ok: false,
          reason: "invalid",
          fields: { name: "check", email: "invalid" },
        })}
      />,
    );
    await fillIn();
    await page.getByRole("button", { name: "Register" }).click();
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent("Please check your full name. Please enter a valid email address.");
    await expect.element(page.getByRole("link", { name: /Luma/ })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Register" })).toBeEnabled();
    expect(pushed()).toEqual([]);
  });

  it("says what to fix in the phone number alone", async () => {
    await render(
      <SignupForm
        {...formProps}
        register={async () => ({ ok: false, reason: "invalid", fields: { phone: "invalid" } })}
      />,
    );
    await fillIn();
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(marchFormCopy.wrong.phone.invalid);
    expect(page.getByRole("alert").element().textContent).not.toContain("full name");
  });

  it("offers the Luma page when Luma didn't take them", async () => {
    await render(<SignupForm {...formProps} register={async () => ({ ok: false, reason: "luma-failed" })} />);
    await fillIn();
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("alert")).toMatchTextContent(/^Sorry, your registration didn.t go through\./);
    await expect
      .element(page.getByRole("link", { name: "Register on our Luma event page instead." }))
      .toHaveAttribute("href", "https://luma.com/pauseai-april-27");
    expect(pushed()).toEqual([]);
  });

  it("offers the Luma page when the server can't be reached", async () => {
    await render(
      <SignupForm
        {...formProps}
        register={async () => {
          throw new Error("offline");
        }}
      />,
    );
    await fillIn();
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByRole("link", { name: "Register on our Luma event page instead." })).toBeVisible();
    expect(pushed()).toEqual([]);
  });

  it("keeps the honeypot off-screen, out of reach of people", async () => {
    await render(<SignupForm {...formProps} register={async () => ({ ok: true })} />);
    const honeypot = document.getElementById("website")!;
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.getBoundingClientRect().right).toBeLessThan(0);
    await expect.element(page.getByRole("link", { name: "privacy policy" })).toHaveAttribute("href", "/privacy");
  });

  it("has no privacy line where it has no policy to link to", async () => {
    await render(<SignupForm {...formProps} register={async () => ({ ok: true })} privacyHref={null} />);
    await expect.element(page.getByRole("button", { name: "Register" })).toBeVisible();
    expect(page.getByText(marchSignupCopy.form.privacy).query()).toBeNull();
    expect(page.getByRole("link", { name: "privacy policy" }).query()).toBeNull();
  });

  it("asks for a city and a postcode it needn't have, with its tick box at its foot, for updates", async () => {
    await render(<SignupForm {...formProps} register={async () => ({ ok: true })} />);
    await expect.element(page.getByLabelText(/City/)).toBeVisible();
    await expect.element(page.getByText(marchFormCopy.phoneHint)).toBeVisible();
    expect(page.getByLabelText(/Postcode/).element()).not.toBeRequired();
    await expect.element(page.getByLabelText(/Postcode/)).toHaveAccessibleName("Postcode (Optional)");
    const box = page.getByRole("checkbox", { name: marchFormCopy.consent }).element();
    // After the postcode, as the last thing asked.
    expect(
      page
        .getByLabelText(/Postcode/)
        .element()
        .compareDocumentPosition(box),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it("asks for no city and a postal code it must have, with its tick box under the phone number, for texts", async () => {
    const sent: unknown[] = [];
    await render(
      <SignupForm
        {...treatyProps}
        register={async (input) => {
          sent.push(input);
          return { ok: true };
        }}
      />,
    );
    expect(page.getByLabelText(/City/).query()).toBeNull();
    // Its words have no hint for the phone number, so nothing sits between the number and the box.
    expect(page.getByText(marchFormCopy.phoneHint).query()).toBeNull();
    expect(page.getByLabelText(/Phone/).element().parentElement!.querySelector("p")).toBeNull();
    const zip = page.getByLabelText("ZIP code");
    expect(zip.element()).toBeRequired();
    await expect.element(zip).toHaveAccessibleName("ZIP code");
    const box = page.getByRole("checkbox", { name: treatyFormCopy.consent });
    await expect.element(box).not.toBeChecked();
    // Between the phone number and the ZIP code.
    expect(page.getByLabelText(/Phone/).element().compareDocumentPosition(box.element())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(zip.element().compareDocumentPosition(box.element())).toBe(Node.DOCUMENT_POSITION_PRECEDING);
    await fillIn();
    await zip.fill("94103");
    await box.click();
    await page.getByRole("button", { name: "Register" }).click();
    await expect.poll(() => sent).toEqual([expect.objectContaining({ city: "", postcode: "94103", consent: true })]);
  });

  it("says what to fix in the postal code, in the form's own words", async () => {
    await render(
      <SignupForm
        {...treatyProps}
        register={async () => ({ ok: false, reason: "invalid", fields: { postcode: "unknown" } })}
      />,
    );
    await fillIn();
    await page.getByLabelText("ZIP code").fill("00000");
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(treatyFormCopy.wrong.postcode.unknown);
    expect(page.getByRole("alert").getByRole("link").query()).toBeNull();
  });

  it("has no spam check without a site key", async () => {
    fakeTurnstile("token-1");
    await render(<SignupForm {...formProps} register={async () => ({ ok: true })} />);
    await expect.element(page.getByRole("button", { name: "Register" })).toBeVisible();
    expect(checks).toBe(0);
  });

  it("sends the spam check's token, says why the check refused, and checks again for the next send", async () => {
    fakeTurnstile("token-1");
    const answers: MarchRegisterResult[] = [{ ok: false, reason: "spam-failed" }, { ok: true }];
    const sent: unknown[] = [];
    await render(
      <SignupForm
        {...formProps}
        turnstileSiteKey="site"
        register={async (input) => {
          sent.push(input);
          return answers.shift()!;
        }}
      />,
    );
    await expect.poll(() => checks).toBe(1);
    fakeTurnstile("token-2");
    await fillIn();
    await page.getByRole("button", { name: "Register" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(spamCheckCopy.refused["spam-failed"]);
    expect(page.getByRole("alert").getByRole("link").query()).toBeNull();
    expect(sent[0]).toMatchObject({ turnstileToken: "token-1" });
    // Its tokens are single use, so the check is drawn again.
    await expect.poll(() => checks).toBe(2);
    await page.getByRole("button", { name: "Register" }).click();
    await expect.poll(() => sent[1]).toMatchObject({ turnstileToken: "token-2" });
  });
});
