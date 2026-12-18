import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { TurnstileApi } from "@/components/ui/Turnstile";
import { marchFormCopy } from "@/lib/content/march-form";
import {
  freezeChoiceCopy,
  freezeFormCopy,
  freezeLozengeNames,
  freezeSignupWords as words,
} from "@/lib/content/safeai-us/march";
import { spamCheckCopy } from "@/lib/content/spam-check";
import type { FreezeSignupId } from "@/lib/events/freeze-signups";
import { MARCHES } from "@/lib/marches";
import type { MarchRegisterResult } from "@/lib/march-registration";
import { PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import FreezeSignupForm from "./FreezeSignupForm";

type Register = (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;

/** The form, still, with nothing listening for it to move on, sent to `register`. */
const form = (register: Register, more: { onRegistered?: (email: string, id: FreezeSignupId) => void } = {}) => (
  <FreezeSignupForm register={register} onRegistered={() => {}} motion="still" onLeft={() => {}} {...more} />
);

const taken: Register = async () => ({ ok: true });

const lozenge = (name: string) => page.getByRole("radio", { name });
const london = () => lozenge(freezeLozengeNames.london);
const elsewhere = () => lozenge(freezeLozengeNames.elsewhere);
const country = () => page.getByRole("combobox", { name: freezeChoiceCopy.country });

async function fillIn() {
  await page.getByLabelText("Full name").fill("Jane Smith");
  await page.getByLabelText("Email address").fill(" jane.smith@example.com ");
}

/** Chooses the country named `name` in the country field. */
async function chooseCountry(name: string) {
  await country().click();
  await page.getByRole("option", { name }).click();
}

type GtagWindow = Window & { gtag?: (...args: unknown[]) => void };

let gtagCalls: unknown[][] = [];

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

beforeEach(() => {
  gtagCalls = [];
  (window as GtagWindow).gtag = (...args) => gtagCalls.push(args);
});

afterEach(() => {
  delete (window as GtagWindow).gtag;
  delete (window as Window & { turnstile?: TurnstileApi }).turnstile;
  checks = 0;
});

describe("FreezeSignupForm", () => {
  it("starts on San Francisco's march: a ZIP code it must have, no city or country, a tick for texts under the phone number, and no privacy line", async () => {
    await render(form(taken));
    await expect.element(page.getByRole("group", { name: freezeChoiceCopy.where })).toBeVisible();
    await expect.element(lozenge(freezeLozengeNames["san-francisco"])).toBeChecked();
    await expect.element(page.getByText(words["san-francisco"].about)).toBeVisible();
    expect(page.getByLabelText("ZIP code").element()).toBeRequired();
    expect(page.getByLabelText(/City/).query()).toBeNull();
    expect(country().query()).toBeNull();
    const box = page.getByRole("checkbox", { name: freezeFormCopy.consent });
    await expect.element(box).not.toBeChecked();
    expect(page.getByLabelText("ZIP code").element().compareDocumentPosition(box.element())).toBe(
      Node.DOCUMENT_POSITION_PRECEDING,
    );
    // Its words have no hint for the phone number.
    expect(page.getByLabelText(/Phone/).element().parentElement!.querySelector("p")).toBeNull();
    expect(page.getByRole("link", { name: marchFormCopy.privacyLink }).query()).toBeNull();
    await expect.element(page.getByRole("button", { name: freezeFormCopy.submit })).toBeVisible();
  });

  it("asks what London's march's own form asks, and says PauseAI UK keeps the sign-up, with its privacy policy", async () => {
    await render(form(taken));
    await london().click();
    await expect.element(london()).toBeChecked();
    await expect.element(page.getByText(words.london.about)).toBeVisible();
    await expect.element(page.getByLabelText(/City/)).toBeVisible();
    await expect.element(page.getByLabelText(/Postcode/)).toHaveAccessibleName("Postcode (Optional)");
    expect(page.getByLabelText(/Postcode/).element()).not.toBeRequired();
    await expect.element(page.getByText(marchFormCopy.phoneHint)).toBeVisible();
    const box = page.getByRole("checkbox", { name: marchFormCopy.consent }).element();
    // After the postcode, as the last thing asked.
    expect(
      page
        .getByLabelText(/Postcode/)
        .element()
        .compareDocumentPosition(box),
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(country().query()).toBeNull();
    await expect.element(page.getByText(new RegExp(PAUSEAI_UK_ORGANISATION.name))).toBeVisible();
    const policy = page.getByRole("link", { name: marchFormCopy.privacyLink });
    await expect.element(policy).toHaveAttribute("href", `${PAUSEAI_UK_ORGANISATION.origin}/privacy`);
    await expect.element(policy).toHaveAttribute("target", "_blank");
  });

  it("asks the country somewhere else, starting on the United States with what San Francisco's asks, and the UK with what London's asks", async () => {
    await render(form(taken));
    await elsewhere().click();
    await expect.element(country()).toHaveValue("United States");
    await expect
      .element(country())
      .toHaveAccessibleDescription(`${freezeChoiceCopy.countryHint} ${freezeChoiceCopy.moreCountries}`);
    await expect.element(page.getByText(words["elsewhere-us"].about)).toBeVisible();
    expect(page.getByLabelText("ZIP code").element()).toBeRequired();
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).toBeVisible();
    await expect.element(page.getByRole("button", { name: words["elsewhere-us"].form.submit })).toBeVisible();
    expect(page.getByRole("link", { name: marchFormCopy.privacyLink }).query()).toBeNull();

    await chooseCountry("United Kingdom");
    await expect.element(country()).toHaveValue("United Kingdom");
    await expect.element(page.getByLabelText(/City/)).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: marchFormCopy.consent })).toBeVisible();
    await expect.element(page.getByRole("link", { name: marchFormCopy.privacyLink })).toBeVisible();
    // Another lozenge and back starts on the first country again.
    await london().click();
    await elsewhere().click();
    await expect.element(country()).toHaveValue("United States");
  });

  it("keeps a name, an email and a phone number from one choice to the next, and starts the rest again", async () => {
    await render(form(taken));
    await fillIn();
    await page.getByLabelText(/Phone/).fill("415 555 0100");
    await page.getByLabelText("ZIP code").fill("94103");
    await page.getByRole("checkbox", { name: freezeFormCopy.consent }).click();
    await elsewhere().click();
    await expect.element(page.getByLabelText("Full name")).toHaveValue("Jane Smith");
    await expect.element(page.getByLabelText(/Phone/)).toHaveValue("415 555 0100");
    await expect.element(page.getByLabelText("ZIP code")).toHaveValue("");
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).not.toBeChecked();
  });

  it("sends each choice as its own sign-up, with what it asks, then tells GA and moves on with the email and the sign-up made", async () => {
    const sent: [FreezeSignupId, unknown][] = [];
    const onRegistered = vi.fn();
    let finish: (result: MarchRegisterResult) => void = () => {};
    window.history.replaceState(null, "", "?utm_source=nl");
    try {
      await render(
        form(
          (id, input) => {
            sent.push([id, input]);
            return new Promise((done) => (finish = done));
          },
          { onRegistered },
        ),
      );
      await fillIn();
      await london().click();
      await page.getByLabelText(/City/).fill("Camden");
      await page.getByLabelText(/Postcode/).fill("NW1 7AA");
      await page.getByRole("checkbox", { name: marchFormCopy.consent }).click();
      await page.getByRole("button", { name: marchFormCopy.submit }).click();
      await expect.element(page.getByRole("button", { name: marchFormCopy.submitting })).toBeDisabled();
      expect(sent).toEqual([
        [
          "london",
          {
            name: "Jane Smith",
            email: "jane.smith@example.com",
            phone: "",
            city: "Camden",
            postcode: "NW1 7AA",
            consent: true,
            utmSource: "nl",
            website: "",
            turnstileToken: "",
          },
        ],
      ]);
      expect(gtagCalls).toEqual([]);
      finish({ ok: true });
      await expect.poll(() => onRegistered.mock.calls).toEqual([["jane.smith@example.com", "london"]]);
      expect(gtagCalls).toEqual([["event", "march_signup", {}]]);
    } finally {
      window.history.replaceState(null, "", window.location.pathname);
    }
  });

  it("sends a sign-up for no march as its country's, with no city where it asks none", async () => {
    const sent: [FreezeSignupId, unknown][] = [];
    const onRegistered = vi.fn();
    await render(
      form(
        async (id, input) => {
          sent.push([id, input]);
          return { ok: true };
        },
        { onRegistered },
      ),
    );
    await fillIn();
    await elsewhere().click();
    await page.getByLabelText("ZIP code").fill("85004");
    await page.getByRole("button", { name: words["elsewhere-us"].form.submit }).click();
    await expect.poll(() => onRegistered.mock.calls).toEqual([["jane.smith@example.com", "elsewhere-us"]]);
    expect(sent).toEqual([["elsewhere-us", expect.objectContaining({ city: "", postcode: "85004", utmSource: "" })]]);
  });

  it("says what to fix in the sign-up's own words, and stays, until another place is chosen", async () => {
    await render(
      form(async () => ({
        ok: false,
        reason: "invalid",
        fields: { name: "check", email: "invalid", phone: "invalid", postcode: "unknown" },
      })),
    );
    await fillIn();
    await page.getByLabelText("ZIP code").fill("00000");
    await page.getByRole("button", { name: freezeFormCopy.submit }).click();
    const { wrong } = freezeFormCopy;
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(
        [wrong.name.check, wrong.email.invalid, wrong.phone.invalid, wrong.postcode.unknown].join(" "),
      );
    expect(page.getByRole("alert").getByRole("link").query()).toBeNull();
    await expect.element(page.getByRole("button", { name: freezeFormCopy.submit })).toBeEnabled();
    await london().click();
    expect(page.getByRole("alert").query()).toBeNull();
  });

  it("offers London's march's page on Luma when the site can't be reached, and San Francisco's none", async () => {
    await render(
      form(async () => {
        throw new Error("offline");
      }),
    );
    await fillIn();
    await page.getByLabelText("ZIP code").fill("94103");
    await page.getByRole("button", { name: freezeFormCopy.submit }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(freezeFormCopy.failed);
    expect(page.getByRole("alert").getByRole("link").query()).toBeNull();
    await london().click();
    await page.getByRole("button", { name: marchFormCopy.submit }).click();
    await expect
      .element(page.getByRole("link", { name: marchFormCopy.lumaFallback }))
      .toHaveAttribute("href", MARCHES["uk-2027-04"].lumaUrl);
  });

  it("keeps the honeypot off-screen, out of reach of people, and has no spam check without a site key", async () => {
    fakeTurnstile("token-1");
    await render(form(taken));
    const honeypot = document.getElementById("website")!;
    expect(honeypot.tabIndex).toBe(-1);
    expect(honeypot.getBoundingClientRect().right).toBeLessThan(0);
    expect(checks).toBe(0);
  });

  it("sends the spam check's token, says why the check refused, and checks again for the next send", async () => {
    fakeTurnstile("token-1");
    const answers: MarchRegisterResult[] = [{ ok: false, reason: "spam-failed" }, { ok: true }];
    const sent: unknown[] = [];
    await render(
      <FreezeSignupForm
        turnstileSiteKey="site"
        register={async (_id, input) => {
          sent.push(input);
          return answers.shift()!;
        }}
        onRegistered={() => {}}
        motion="still"
        onLeft={() => {}}
      />,
    );
    await expect.poll(() => checks).toBe(1);
    fakeTurnstile("token-2");
    await fillIn();
    await page.getByLabelText("ZIP code").fill("94103");
    await page.getByRole("button", { name: freezeFormCopy.submit }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(spamCheckCopy.refused["spam-failed"]);
    expect(sent[0]).toMatchObject({ turnstileToken: "token-1" });
    // Its tokens are single use, so the check is drawn again.
    await expect.poll(() => checks).toBe(2);
    await page.getByRole("button", { name: freezeFormCopy.submit }).click();
    await expect.poll(() => sent[1]).toMatchObject({ turnstileToken: "token-2" });
  });
});
