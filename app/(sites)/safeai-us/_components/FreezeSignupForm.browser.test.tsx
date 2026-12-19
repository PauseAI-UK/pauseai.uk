import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent } from "vitest/browser";
import type { TurnstileApi } from "@/components/ui/Turnstile";
import { marchFormCopy } from "@/lib/content/march-form";
import {
  freezeChoiceCopy,
  freezeCityCopy,
  freezeFormCopy,
  freezeLozengeNames,
  freezePrivacyPath,
  freezeSignupWords as words,
  freezeMarchesWritten,
} from "@/lib/content/safeai-us/march";
import { spamCheckCopy } from "@/lib/content/spam-check";
import { FREEZE_SIGNUPS, type FreezeSignupId } from "@/lib/events/freeze-signups";
import { MARCHES } from "@/lib/marches";
import type { MarchRegisterResult } from "@/lib/march-registration";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import FreezeChoice from "./FreezeChoice";
import { exampleCities, exampleCountries, findExampleCities } from "./FreezeCityField.examples";
import FreezeSignupForm from "./FreezeSignupForm";
import { exampleCounts, noCounts } from "./FreezeSignupForm.examples";

type Register = (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;

/** The form, still, with nothing listening for it to move on, sent to `register`. */
const form = (
  register: Register,
  more: {
    onRegistered?: (email: string, id: FreezeSignupId) => void;
    counts?: Record<FreezeSignupId, number | null>;
  } = {},
) => (
  <FreezeChoice>
    <FreezeSignupForm
      marches={freezeMarchesWritten}
      counts={noCounts}
      countries={exampleCountries}
      findCities={findExampleCities}
      register={register}
      onRegistered={() => {}}
      motion="still"
      onLeft={() => {}}
      {...more}
    />
  </FreezeChoice>
);

const taken: Register = async () => ({ ok: true });

const lozenge = (name: string) => page.getByRole("radio", { name });
const london = () => lozenge(freezeLozengeNames.london);
const elsewhere = () => lozenge(freezeLozengeNames.elsewhere);
const country = () => page.getByRole("combobox", { name: freezeChoiceCopy.country });
const city = () => page.getByRole("combobox", { name: freezeCityCopy.label });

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
  it("starts on San Francisco's march: a ZIP code it needn't have, no country, a tick for texts under the phone number, and that Safe AI Alliance US keeps the sign-up, with its privacy policy", async () => {
    await render(form(taken));
    await expect.element(page.getByRole("group", { name: freezeChoiceCopy.where })).toBeVisible();
    // Its question is its heading, in the look of the marches' form's, whose own it hasn't.
    const question = page.getByText(freezeChoiceCopy.where).element();
    expect(question.tagName).toBe("LEGEND");
    expect(getComputedStyle(question).fontWeight).toBe("600");
    expect(page.getByText(freezeFormCopy.head).query()).toBeNull();
    await expect.element(lozenge(freezeLozengeNames["san-francisco"])).toBeChecked();
    // No lozenge is put back by the browser on a reload, out of step with what the form shows.
    for (const each of page.getByRole("radio").elements()) expect(each).toHaveAttribute("autocomplete", "off");
    await expect.element(page.getByText(words["san-francisco"].about)).toBeVisible();
    // A march's line says what the sign-up is for, so it has no title.
    expect(page.getByRole("heading").query()).toBeNull();
    await expect.element(page.getByLabelText(/ZIP code/)).toHaveAccessibleName("ZIP code (Optional)");
    expect(page.getByLabelText(/ZIP code/).element()).not.toBeRequired();
    expect(country().query()).toBeNull();
    const box = page.getByRole("checkbox", { name: freezeFormCopy.consent });
    await expect.element(box).not.toBeChecked();
    expect(
      page
        .getByLabelText(/ZIP code/)
        .element()
        .compareDocumentPosition(box.element()),
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
    // Its words have no hint for the phone number.
    expect(page.getByLabelText(/Phone/).element().parentElement!.querySelector("p")).toBeNull();
    await expect.element(page.getByText(new RegExp(`${ALLIANCE_ORGANISATION.name} keeps your details`))).toBeVisible();
    const policy = page.getByRole("link", { name: freezeFormCopy.privacyLink });
    await expect.element(policy).toHaveAttribute("href", freezePrivacyPath);
    await expect.element(policy).toHaveAttribute("target", "_blank");
    await expect.element(page.getByRole("button", { name: freezeFormCopy.submit })).toBeVisible();
  });

  it("says how many are going to each march under its lozenge, and none under the one for anywhere else", async () => {
    await render(form(taken, { counts: exampleCounts }));
    const under = (name: string) => lozenge(name).element().closest("div")!.parentElement!.textContent;
    expect(under(freezeLozengeNames["san-francisco"])).toBe(`${freezeLozengeNames["san-francisco"]}820 going`);
    expect(under(freezeLozengeNames.london)).toBe(`${freezeLozengeNames.london}420 going`);
    expect(under(freezeLozengeNames.elsewhere)).toBe(freezeLozengeNames.elsewhere);
  });

  it("says nothing under a march's lozenge when Luma can't say how many are going", async () => {
    await render(form(taken));
    expect(page.getByText(/going/).query()).toBeNull();
  });

  it("links London's lozenge to its march's own page on PauseAI UK's site, in a new tab, outside the choice's name", async () => {
    await render(form(taken));
    await expect.element(page.getByRole("radio", { name: freezeLozengeNames.london, exact: true })).toBeInTheDocument();
    const out = page.getByRole("link", { name: /opens in a new tab/ });
    await expect.element(out).toHaveAttribute("href", FREEZE_SIGNUPS.london.marchPage!);
    await expect.element(out).toHaveAttribute("target", "_blank");
    expect(FREEZE_SIGNUPS.london.marchPage).toBe(`${PAUSEAI_UK_ORGANISATION.origin}${MARCHES["uk-2027-04"].path}`);
    expect(FREEZE_SIGNUPS["san-francisco"].marchPage).toBeNull();
    expect(page.getByRole("link", { name: /opens in a new tab/ }).elements()).toHaveLength(1);
  });

  it("asks what London's march's own form asks, and says PauseAI UK keeps the sign-up, with its privacy policy", async () => {
    await render(form(taken));
    await london().click();
    await expect.element(london()).toBeChecked();
    await expect.element(page.getByText(words.london.about)).toBeVisible();
    // No march's form asks a city.
    expect(page.getByLabelText(/City/).query()).toBeNull();
    await expect.element(page.getByLabelText(/Postcode/)).toHaveAccessibleName("Postcode (Optional)");
    expect(page.getByLabelText(/Postcode/).element()).not.toBeRequired();
    await expect.element(page.getByText("For local and constituency campaigns")).toBeVisible();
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

  it("asks the country somewhere else, starting on the United States with what San Francisco's asks, and the UK with what London's asks, but each a postal code it must have", async () => {
    await render(form(taken));
    await elsewhere().click();
    await expect.element(country()).toHaveValue("United States");
    await expect.element(country()).toHaveAccessibleDescription(freezeChoiceCopy.countryHint);
    // What it's for is a title, a level below the band's heading, bold, and no march's line is under the lozenges.
    const title = page.getByRole("heading", { level: 3, name: words["elsewhere-us"].title });
    await expect.element(title).toBeVisible();
    expect(getComputedStyle(title.element()).fontWeight).toBe("600");
    expect(page.getByText(words["san-francisco"].about).query()).toBeNull();
    // The name is theirs, as the country is asked above it.
    await expect.element(page.getByLabelText("Your name")).toBeVisible();
    expect(page.getByLabelText("Full name").query()).toBeNull();
    await expect.element(page.getByLabelText(/ZIP code/)).toHaveAccessibleName("ZIP code");
    expect(page.getByLabelText(/ZIP code/).element()).toBeRequired();
    await expect.element(page.getByText("So we know when a march is near you")).toBeVisible();
    expect(page.getByText(freezeFormCopy.postcodeHint).query()).toBeNull();
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).toBeVisible();
    await expect.element(page.getByRole("button", { name: words["elsewhere-us"].form.submit })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: freezeFormCopy.privacyLink }))
      .toHaveAttribute("href", freezePrivacyPath);

    await chooseCountry("United Kingdom");
    await expect.element(country()).toHaveValue("United Kingdom");
    await expect.element(page.getByRole("heading", { level: 3, name: words["elsewhere-gb"].title })).toBeVisible();
    await expect.element(page.getByLabelText("Your name")).toBeVisible();
    await expect.element(page.getByLabelText(/Postcode/)).toHaveAccessibleName("Postcode");
    expect(page.getByLabelText(/Postcode/).element()).toBeRequired();
    await expect.element(page.getByRole("checkbox", { name: marchFormCopy.consent })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: marchFormCopy.privacyLink }))
      .toHaveAttribute("href", `${PAUSEAI_UK_ORGANISATION.origin}/privacy`);
    // Another lozenge and back starts on the first country again.
    await london().click();
    await elsewhere().click();
    await expect.element(country()).toHaveValue("United States");
  });

  it("asks someone in any other country their city, picked from the list, with no phone number or postal code, and no tick, as its line by the button says signing up is for its emails", async () => {
    await render(form(taken));
    await elsewhere().click();
    await country().click();
    // The countries with a sign-up of their own come first, then every other.
    expect([...document.querySelectorAll('[role="option"]')].map((option) => option.textContent)).toEqual([
      "United States",
      "United Kingdom",
      "France",
      "Germany",
    ]);
    await page.getByRole("option", { name: "Germany" }).click();
    await expect.element(country()).toHaveValue("Germany");
    const world = words["elsewhere-world"];
    await expect.element(page.getByRole("heading", { level: 3, name: world.title })).toBeVisible();
    await expect.element(page.getByLabelText("Your name")).toBeVisible();
    expect(page.getByLabelText(/Phone/).query()).toBeNull();
    expect(page.getByLabelText(/ZIP code/).query()).toBeNull();
    await expect.element(city()).toHaveAttribute("placeholder", freezeCityCopy.placeholder("Germany"));
    expect(page.getByRole("checkbox").query()).toBeNull();
    await expect.element(page.getByText(/emails from Safe AI Alliance US/)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: freezeFormCopy.privacyLink }))
      .toHaveAttribute("href", freezePrivacyPath);
  });

  it("sends the city picked by its id, with its country, and starts the city again when the country changes", async () => {
    const sent: [FreezeSignupId, unknown][] = [];
    await render(
      form(async (id, input) => {
        sent.push([id, input]);
        return { ok: false, reason: "invalid", fields: { city: "unknown" } };
      }),
    );
    await fillIn();
    await elsewhere().click();
    await chooseCountry("Germany");
    const world = words["elsewhere-world"];
    await city().fill("ber");
    await page.getByRole("option", { name: /^Berlin/ }).click();
    await expect.element(city()).toHaveValue("Berlin");
    await page.getByRole("button", { name: world.form.submit }).click();
    await expect
      .poll(() => sent)
      .toEqual([
        [
          "elsewhere-world",
          {
            name: "Jane Smith",
            email: "jane.smith@example.com",
            phone: "",
            postcode: "",
            country: "DE",
            city: exampleCities[0].id,
            consent: false,
            utmSource: "",
            website: "",
            turnstileToken: "",
          },
        ],
      ]);
    // What the server says is wrong with the city is said in the sign-up's own words.
    await expect.element(page.getByRole("alert")).toHaveTextContent(world.form.wrong.city.unknown);
    // Another country starts the city again, and takes what was wrong away.
    await chooseCountry("France");
    await expect.element(city()).toHaveValue("");
    await expect.element(city()).toHaveAttribute("placeholder", freezeCityCopy.placeholder("France"));
    expect(page.getByRole("alert").query()).toBeNull();
    // Its cities are asked for as that country's.
    await city().fill("ber");
    await expect.element(page.getByText(freezeCityCopy.none("France"))).toBeVisible();
  });

  it("sends nothing with a city typed and not picked: it says so at the city's box, with the keys there, until one is picked", async () => {
    const sent: unknown[] = [];
    await render(
      form(async (_id, input) => {
        sent.push(input);
        return { ok: true };
      }),
    );
    await fillIn();
    await elsewhere().click();
    await chooseCountry("Germany");
    const world = words["elsewhere-world"];
    await city().fill("ber");
    await expect.element(page.getByRole("option", { name: /^Berlin/ })).toBeVisible();
    // Its list, which covers the button, is closed without picking.
    await userEvent.keyboard("{Escape}");
    await page.getByRole("button", { name: world.form.submit }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(world.form.wrong.city.missing);
    await expect.element(city()).toHaveFocus();
    expect(sent).toEqual([]);
    await expect.element(page.getByRole("button", { name: world.form.submit })).toBeEnabled();
    // Its list is back, to pick from, and picking takes what was wrong away.
    await page.getByRole("option", { name: /^Berlin/ }).click();
    expect(page.getByRole("alert").query()).toBeNull();
    await page.getByRole("button", { name: world.form.submit }).click();
    await expect.poll(() => sent).toEqual([expect.objectContaining({ country: "DE", city: exampleCities[0].id })]);
  });

  it("keeps a name, an email and a phone number from one choice to the next, and starts the rest again", async () => {
    await render(form(taken));
    await fillIn();
    await page.getByLabelText(/Phone/).fill("415 555 0100");
    await page.getByLabelText(/ZIP code/).fill("94103");
    await page.getByRole("checkbox", { name: freezeFormCopy.consent }).click();
    await elsewhere().click();
    await expect.element(page.getByLabelText("Your name")).toHaveValue("Jane Smith");
    await expect.element(page.getByLabelText(/Phone/)).toHaveValue("415 555 0100");
    await expect.element(page.getByLabelText(/ZIP code/)).toHaveValue("");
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
            postcode: "NW1 7AA",
            country: "GB",
            city: null,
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

  it("sends a sign-up for no march as its country's", async () => {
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
    await page.getByLabelText(/ZIP code/).fill("85004");
    await page.getByRole("button", { name: words["elsewhere-us"].form.submit }).click();
    await expect.poll(() => onRegistered.mock.calls).toEqual([["jane.smith@example.com", "elsewhere-us"]]);
    expect(sent).toEqual([["elsewhere-us", expect.objectContaining({ postcode: "85004", utmSource: "" })]]);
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
    await page.getByLabelText(/ZIP code/).fill("00000");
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
    // Somewhere else, the name it won't take is "your name", as its label says.
    await elsewhere().click();
    await page.getByLabelText(/ZIP code/).fill("00000");
    await page.getByRole("button", { name: words["elsewhere-us"].form.submit }).click();
    const us = words["elsewhere-us"].form.wrong;
    expect(us.name.check).toBe("Please check your name.");
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent([us.name.check, us.email.invalid, us.phone.invalid, us.postcode.unknown].join(" "));
    await chooseCountry("United Kingdom");
    await page.getByLabelText(/Postcode/).fill("M1 1AE");
    await page.getByRole("button", { name: words["elsewhere-gb"].form.submit }).click();
    const uk = words["elsewhere-gb"].form.wrong;
    // Its postcode is never unknown, as nothing checks one against a list.
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent([uk.name.check, uk.email.invalid, uk.phone.invalid].join(" "));
  });

  it("offers London's march's page on Luma when the site can't be reached, and San Francisco's none", async () => {
    await render(
      form(async () => {
        throw new Error("offline");
      }),
    );
    await fillIn();
    await page.getByLabelText(/ZIP code/).fill("94103");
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
      <FreezeChoice>
        <FreezeSignupForm
          marches={freezeMarchesWritten}
          counts={noCounts}
          countries={exampleCountries}
          findCities={findExampleCities}
          turnstileSiteKey="site"
          register={async (_id, input) => {
            sent.push(input);
            return answers.shift()!;
          }}
          onRegistered={() => {}}
          motion="still"
          onLeft={() => {}}
        />
      </FreezeChoice>,
    );
    await expect.poll(() => checks).toBe(1);
    fakeTurnstile("token-2");
    await fillIn();
    await page.getByLabelText(/ZIP code/).fill("94103");
    await page.getByRole("button", { name: freezeFormCopy.submit }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(spamCheckCopy.refused["spam-failed"]);
    expect(sent[0]).toMatchObject({ turnstileToken: "token-1" });
    // Its tokens are single use, so the check is drawn again.
    await expect.poll(() => checks).toBe(2);
    await page.getByRole("button", { name: freezeFormCopy.submit }).click();
    await expect.poll(() => sent[1]).toMatchObject({ turnstileToken: "token-2" });
  });
});
