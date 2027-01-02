import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page, userEvent, type Locator } from "vitest/browser";
import type { TurnstileApi } from "@/components/ui/Turnstile";
import { marchFormCopy } from "@/lib/content/march-form";
import { marchPlaceNames, marchPlacesCopy } from "@/lib/content/march-places";
import {
  freezeChoiceCopy,
  freezeCityCopy,
  freezeFormCopy,
  freezeMarchesWritten,
  freezeSignupWords as words,
} from "@/lib/content/freeze-signups";
import { spamCheckCopy } from "@/lib/content/spam-check";
import type { FreezeSignupId } from "@/lib/events/freeze-signups";
import type { PageCity, MarchPlaceId } from "@/lib/events/march-places";
import { MARCHES } from "@/lib/marches";
import type { MarchRegisterResult } from "@/lib/march-registration";
import { ALLIANCE_ORGANISATION, PAUSEAI_UK_ORGANISATION } from "@/lib/organisations";
import FreezeChoice from "./FreezeChoice";
import { exampleCities, exampleCountries, findExampleCities } from "./FreezeCityField.examples";
import FreezeSignupForm from "./FreezeSignupForm";
import { exampleCounts, noCounts } from "./FreezeSignupForm.examples";

type Register = (id: FreezeSignupId, input: unknown) => Promise<MarchRegisterResult>;

/** The form, still, with nothing listening for it to move on, sent to `register`, on the page of San Francisco's march, or the one in `own`. */
const form = (
  register: Register,
  {
    own = "san-francisco",
    ...more
  }: {
    onRegistered?: (email: string, id: FreezeSignupId) => void;
    counts?: Record<MarchPlaceId, number | null>;
    own?: PageCity;
    turnstileSiteKey?: string;
  } = {},
) => (
  <FreezeChoice own={own}>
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
const sanFrancisco = () => lozenge(marchPlaceNames["san-francisco"]);
const london = () => lozenge(marchPlaceNames.london);
const elsewhere = () => lozenge(marchPlaceNames.elsewhere);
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
  it("starts on San Francisco's march: a ZIP code it needn't have, no country, a tick for texts under the phone number, and that March to Freeze AI keeps the sign-up, with its privacy policy", async () => {
    await render(form(taken));
    await expect.element(page.getByRole("group", { name: marchPlacesCopy.where })).toBeVisible();
    // Its question is its heading.
    const question = page.getByText(marchPlacesCopy.where).element();
    expect(question.tagName).toBe("LEGEND");
    expect(getComputedStyle(question).fontWeight).toBe("600");
    await expect.element(lozenge(marchPlaceNames["san-francisco"])).toBeChecked();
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
    await expect.element(policy).toHaveAttribute("href", "/privacy");
    await expect.element(policy).toHaveAttribute("target", "_blank");
    await expect.element(page.getByRole("button", { name: freezeFormCopy.submit })).toBeVisible();
  });

  it("says how many are going to each march under its lozenge, and none under the one for anywhere else", async () => {
    await render(form(taken, { counts: exampleCounts }));
    const under = (place: Locator) => place.element().closest("div")!.textContent;
    expect(under(sanFrancisco())).toBe(`${marchPlaceNames["san-francisco"]}820 going`);
    expect(under(london())).toBe(`${marchPlaceNames.london}420 going`);
    expect(under(elsewhere())).toBe(marchPlaceNames.elsewhere);
  });

  it("says nothing under a march's lozenge when Luma can't say how many are going", async () => {
    await render(form(taken));
    expect(page.getByText(/going/).query()).toBeNull();
  });

  it("chooses London's march, asking what PauseAI UK's own form asks, with that PauseAI UK keeps the sign-up", async () => {
    await render(form(taken));
    await london().click();
    await expect.element(london()).toBeChecked();
    await expect.element(page.getByText(words.london.about)).toBeVisible();
    await expect.element(page.getByLabelText(/Postcode/)).toHaveAccessibleName("Postcode (Optional)");
    await expect.element(page.getByText(marchFormCopy.phoneHint)).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: marchFormCopy.consent })).not.toBeChecked();
    await expect
      .element(page.getByText(new RegExp(`${PAUSEAI_UK_ORGANISATION.name} keeps your details`)))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: marchFormCopy.privacyLink }))
      .toHaveAttribute("href", `${PAUSEAI_UK_ORGANISATION.origin}/privacy`);
  });

  it("asks a phone number, with a tick for texts, and no postal code for a march outside the US and the UK, its line by the button saying signing up is for its emails", async () => {
    await render(form(taken));
    await lozenge(marchPlaceNames.oslo).click();
    await expect.element(page.getByText(words.oslo.about)).toBeVisible();
    await expect.element(page.getByLabelText(/Phone/)).toHaveAccessibleName("Phone (Optional)");
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).not.toBeChecked();
    expect(page.getByLabelText(/ZIP code/).query()).toBeNull();
    expect(city().query()).toBeNull();
    await expect.element(page.getByText(/emails from March to Freeze AI/)).toBeVisible();
  });

  it("starts on London on its march's page, with every other city and somewhere else beside it, and the UK the first country there", async () => {
    await render(form(taken, { own: "london" }));
    const names = page
      .getByRole("radio")
      .elements()
      .map((each) => each.closest("label")!.textContent);
    expect(names).toEqual([
      marchPlaceNames.london,
      marchPlaceNames["san-francisco"],
      marchPlaceNames["new-york"],
      marchPlaceNames.oslo,
      marchPlaceNames.berlin,
      marchPlaceNames.munich,
      marchPlaceNames.canberra,
      marchPlaceNames.elsewhere,
    ]);
    await expect.element(london()).toBeChecked();
    // Each organisation's policy is a page of its own site, and at its own address from the other's.
    const policy = page.getByRole("link", { name: marchFormCopy.privacyLink });
    await expect.element(policy).toHaveAttribute("href", "/privacy");
    await sanFrancisco().click();
    await expect.element(page.getByText(new RegExp(`${ALLIANCE_ORGANISATION.name} keeps your details`))).toBeVisible();
    await expect.element(policy).toHaveAttribute("href", `${ALLIANCE_ORGANISATION.origin}/privacy`);
    await elsewhere().click();
    await expect.element(country()).toHaveValue("United Kingdom");
    await expect.element(policy).toHaveAttribute("href", "/privacy");
  });

  it("never takes a tick given to one organisation as another's", async () => {
    await render(form(taken, { own: "london" }));
    await page.getByRole("checkbox", { name: marchFormCopy.consent }).click();
    await sanFrancisco().click();
    await expect.element(page.getByRole("checkbox", { name: freezeFormCopy.consent })).not.toBeChecked();
    await london().click();
    await expect.element(page.getByRole("checkbox", { name: marchFormCopy.consent })).not.toBeChecked();
  });

  it("asks the country somewhere else, starting on the United States with what San Francisco's asks, and the UK with what PauseAI UK's march's form asks, but each a postal code it must have", async () => {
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
      .toHaveAttribute("href", "/privacy");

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
    await sanFrancisco().click();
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
      "Norway",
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
    await expect.element(page.getByText(/emails from March to Freeze AI/)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: freezeFormCopy.privacyLink }))
      .toHaveAttribute("href", "/privacy");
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
            phoneCountry: "DE",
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

  it("starts the phone number's calling code on the country of the march chosen, and sends the one picked", async () => {
    const sent: unknown[] = [];
    await render(
      form(async (_, input) => {
        sent.push(input);
        return { ok: true };
      }),
    );
    const code = page.getByRole("combobox", { name: freezeChoiceCopy.callingCode });
    await expect.element(code).toHaveValue("US");
    await london().click();
    await expect.element(code).toHaveValue("GB");
    await lozenge(marchPlaceNames.oslo).click();
    await expect.element(code).toHaveValue("NO");
    expect(code.element().parentElement!.querySelector("span")!.textContent).toBe("+47");
    // A number typed keeps its country, whichever march is chosen after, until it's emptied.
    await page.getByLabelText(/Phone/).fill("412 34 567");
    await sanFrancisco().click();
    await expect.element(code).toHaveValue("NO");
    await page.getByLabelText(/Phone/).fill("");
    await expect.element(code).toHaveValue("US");
    await code.selectOptions("Germany (+49)");
    await page.getByLabelText(/Phone/).fill("030 123456");
    await fillIn();
    await page.getByRole("button", { name: freezeFormCopy.submit }).click();
    await expect.poll(() => sent).toEqual([expect.objectContaining({ phone: "030 123456", phoneCountry: "DE" })]);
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
      await page.getByLabelText(/ZIP code/).fill("94103");
      await page.getByRole("checkbox", { name: freezeFormCopy.consent }).click();
      await page.getByRole("button", { name: freezeFormCopy.submit }).click();
      await expect.element(page.getByRole("button", { name: freezeFormCopy.submitting })).toBeDisabled();
      expect(sent).toEqual([
        [
          "san-francisco",
          {
            name: "Jane Smith",
            email: "jane.smith@example.com",
            phone: "",
            phoneCountry: "US",
            postcode: "94103",
            country: "US",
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
      await expect.poll(() => onRegistered.mock.calls).toEqual([["jane.smith@example.com", "san-francisco"]]);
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
    // Somewhere else, the name it won't take is "your name", as its label says.
    await elsewhere().click();
    expect(page.getByRole("alert").query()).toBeNull();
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

  it("says so when the site can't be reached, offering London's page on Luma, and none for San Francisco's march, which has none", async () => {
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
      form(
        async (_id, input) => {
          sent.push(input);
          return answers.shift()!;
        },
        { turnstileSiteKey: "site" },
      ),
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

  it("has no spam check on London's sign-up, which has none, and draws it for one that has", async () => {
    fakeTurnstile("token-1");
    await render(form(taken, { own: "london", turnstileSiteKey: "site" }));
    await expect.element(london()).toBeChecked();
    expect(checks).toBe(0);
    await sanFrancisco().click();
    await expect.poll(() => checks).toBe(1);
  });
});
