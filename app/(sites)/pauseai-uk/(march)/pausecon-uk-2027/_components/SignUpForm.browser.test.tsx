import { markedPieces, partWords, unmarked } from "@/lib/marked";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import type { TurnstileApi } from "@/components/ui/Turnstile";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-uk-2027";
import { pauseConSignupCopy as copy } from "@/lib/content/pauseai-uk/pausecon-signup";
import { spamCheckCopy } from "@/lib/content/spam-check";
import { takeReported } from "@/tests/browser/reported";
import MarchSignupFrame from "../../../../_components/MarchSignupFrame";
import { readSignUpDraft } from "./draft.client";
import SignUpForm from "./SignUpForm";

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

afterEach(() => {
  sessionStorage.clear();
  checks = 0;
  delete (window as Window & { turnstile?: TurnstileApi }).turnstile;
  window.history.replaceState(null, "", "/");
});

const SIGNED_UP: PauseConSignupResult = {
  ok: true,
  days: [{ day: "saturday", status: "registered", url: "https://luma.com/saturday" }],
  bed: false,
  waiting: false,
  march: false,
};

/** The form, answering each send with the next of `answers`, an error thrown; not `bedsOpen`, once accommodation has closed. */
async function form(answers: (PauseConSignupResult | Error)[], turnstileSiteKey?: string, bedsOpen = true) {
  const signUp = vi.fn<(input: unknown) => Promise<PauseConSignupResult>>(async () => {
    const answer = answers.shift()!;
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const onSignedUp = vi.fn();
  const onAlready = vi.fn();
  await render(
    <MarchSignupFrame>
      <SignUpForm
        bedsOpen={bedsOpen}
        turnstileSiteKey={turnstileSiteKey}
        signUp={signUp}
        onSignedUp={onSignedUp}
        onAlready={onAlready}
      />
    </MarchSignupFrame>,
  );
  return { signUp, onSignedUp, onAlready };
}

const send = () => page.getByRole("button", { name: copy.submit }).click();
/** An event's switch, in its date's group, by its name, times and what happens. */
const day = (which: keyof typeof copy.events.day) => {
  const { name, when, times, what } = copy.events.day[which];
  return page.getByRole("group", { name: when }).getByRole("switch", { name: `${name} ${times} · ${what}` });
};
const choose = (question: string, answer: string) =>
  page.getByRole("radiogroup", { name: question }).getByRole("radio", { name: answer }).click();
/** The march's question, as its buttons are named. */
const MARCH = unmarked(copy.march.question);

describe("SignUpForm", () => {
  it("sends the days ticked and what was typed, with the link they came by, and moves on", async () => {
    window.history.replaceState(null, "", "/pausecon-uk-2027/sign-up?utm_source=nl");
    const { signUp, onSignedUp } = await form([SIGNED_UP]);
    await day("monday").click();
    await day("saturday").click();
    await day("monday").click();
    await choose(copy.events.bed, copy.events.no);
    await page.getByLabelText(copy.about.name).fill("Ali Khan");
    await page.getByLabelText(copy.about.email).fill("ali@example.com");
    await page.getByLabelText(copy.about.phone).fill("07700 900123");
    await page.getByLabelText(/access needs/).fill("Step-free access.");
    await page.getByRole("checkbox", { name: /code of conduct/ }).click();
    await page.getByRole("checkbox", { name: copy.consent }).click();
    await choose(MARCH, copy.events.no);
    await send();
    await expect.poll(() => onSignedUp.mock.calls).toEqual([[SIGNED_UP, undefined]]);
    expect(signUp).toHaveBeenCalledWith({
      days: ["saturday"],
      bed: "no",
      uk: "",
      name: "Ali Khan",
      email: "ali@example.com",
      phone: "07700 900123",
      postcode: "",
      address: "",
      access: "Step-free access.",
      conduct: true,
      adult: "",
      involved: "",
      concerned: "",
      why: "",
      march: "no",
      consent: true,
      utmSource: "nl",
      turnstileToken: "",
    });
  });

  it("asks someone who ticks the lobby whether they live in the UK, and one who does for their postcode and address", async () => {
    const { signUp, onSignedUp } = await form([
      { ok: false, reason: "invalid", fields: { uk: "missing" } },
      SIGNED_UP,
      SIGNED_UP,
    ]);
    expect(page.getByRole("heading", { name: copy.lobby.title }).query()).toBeNull();
    await day("lobby").click();
    await expect.element(page.getByRole("heading", { name: copy.lobby.title })).toBeVisible();
    // Nothing more is asked until they say, and the form says so when it's sent without.
    expect(page.getByLabelText(copy.lobby.postcode).query()).toBeNull();
    expect(page.getByLabelText(copy.lobby.address).query()).toBeNull();
    await send();
    await expect.element(page.getByText(copy.errors.uk)).toBeVisible();
    await choose(copy.lobby.uk, copy.events.yes);
    expect(page.getByText(copy.errors.uk).query()).toBeNull();
    await page.getByLabelText(copy.about.name).fill(" Ali Khan ");
    await page.getByLabelText(copy.about.email).fill("ali@example.com ");
    await page.getByLabelText(copy.lobby.postcode).fill("sw1a1aa ");
    await page.getByLabelText(copy.lobby.address).fill("1 High Street");
    await send();
    await expect
      .poll(() => signUp.mock.calls[1]?.[0])
      .toMatchObject({ days: ["lobby"], uk: "yes", postcode: "sw1a1aa ", address: "1 High Street", utmSource: "" });
    // Taken, it hands on their name, postcode and address as the lobby's campaign shows them.
    await expect
      .poll(() => onSignedUp.mock.calls[0])
      .toEqual([
        SIGNED_UP,
        { name: "Ali Khan", address: "1 High Street", postcode: "SW1A 1AA", email: "ali@example.com" },
      ]);

    // Someone who doesn't is asked for neither, and what was typed isn't sent or handed on.
    await choose(copy.lobby.uk, copy.events.no);
    expect(page.getByLabelText(copy.lobby.postcode).query()).toBeNull();
    await send();
    await expect.poll(() => signUp.mock.calls[2]?.[0]).toMatchObject({ uk: "no", postcode: "", address: "" });
    await expect.poll(() => onSignedUp.mock.calls[1]).toEqual([SIGNED_UP, undefined]);
  });

  it("sets the events out by date, each with its name over its times and what happens, Sunday's two together", async () => {
    await form([]);
    const dates = page
      .getByRole("group")
      .all()
      .filter((group) => group.element().getAttribute("aria-label"));
    expect(dates.map((date) => date.element().getAttribute("aria-label"))).toEqual([
      "Saturday 27 February",
      "Sunday 28 February",
      "Monday 1 March",
      "Tuesday 2 March",
    ]);
    const sunday = page.getByRole("group", { name: "Sunday 28 February" });
    expect(sunday.getByRole("switch").all()).toHaveLength(2);
    // Beside the two, the date as a calendar's page has it, in neither's row.
    const date = sunday.element().querySelector("[aria-hidden]")!;
    expect(date.textContent).toBe("Sun28Feb");
    expect(date.closest("button")).toBeNull();
    // A day with one event is one row to press, its date in it.
    expect(day("saturday").element().querySelector("[aria-hidden]")!.textContent).toBe("Sat27Feb");
    // Each row has the event's name, as the page's strip of days has it, over its times and what happens.
    const words = day("panel").element().querySelectorAll("span > span");
    expect([...words].map((line) => line.textContent)).toEqual([
      "Special Guest Panel",
      "7pm to 9pm · headline speakers, limited places",
    ]);
  });

  it("keeps what's filled in as it goes, and finds it again when the form is opened anew", async () => {
    const props = { bedsOpen: true, signUp: async () => SIGNED_UP, onSignedUp: () => {}, onAlready: () => {} };
    const first = await render(<SignUpForm {...props} />);
    await day("lobby").click();
    await choose(copy.events.bed, copy.events.no);
    await choose(copy.lobby.uk, copy.events.yes);
    await page.getByLabelText(copy.about.name).fill("Ali Khan");
    await page.getByLabelText(copy.lobby.postcode).fill("SW1A 1AA");
    await page.getByRole("checkbox", { name: copy.consent }).click();
    await expect.poll(() => readSignUpDraft()?.typed.postcode).toBe("SW1A 1AA");
    await first.unmount();

    // Opened again, as after a reload.
    await render(<SignUpForm {...props} />);
    await expect.element(page.getByLabelText(copy.about.name)).toHaveValue("Ali Khan");
    await expect.element(page.getByLabelText(copy.lobby.postcode)).toHaveValue("SW1A 1AA");
    await expect.element(page.getByRole("checkbox", { name: copy.consent })).toBeChecked();
    await expect.element(day("lobby")).toBeChecked();
    await expect.element(day("panel")).not.toBeChecked();
    await expect
      .element(page.getByRole("radiogroup", { name: copy.events.bed }).getByRole("radio", { name: copy.events.no }))
      .toHaveAttribute("aria-checked", "true");
  });

  it("once accommodation has closed, chooses No for it, says it's too late to book, and won't take Yes", async () => {
    const { signUp } = await form([SIGNED_UP], undefined, false);
    const bed = page.getByRole("radiogroup", { name: copy.events.bed });
    await expect.element(page.getByText(copy.events.bedClosed)).toBeVisible();
    expect(page.getByText(copy.events.bedHint).query()).toBeNull();
    await expect.element(bed.getByRole("radio", { name: copy.events.no })).toHaveAttribute("aria-checked", "true");
    await expect.element(bed.getByRole("radio", { name: copy.events.yes })).toBeDisabled();
    await day("saturday").click();
    await send();
    await expect.poll(() => signUp.mock.calls).toHaveLength(1);
    expect(signUp.mock.calls[0][0]).toMatchObject({ days: ["saturday"], bed: "no" });
  });

  it("chooses No for accommodation once it has closed, whatever the tab kept from before", async () => {
    const props = { signUp: async () => SIGNED_UP, onSignedUp: () => {}, onAlready: () => {} };
    const first = await render(<SignUpForm bedsOpen {...props} />);
    await choose(copy.events.bed, copy.events.yes);
    await expect.poll(() => readSignUpDraft()?.bed).toBe("yes");
    await first.unmount();

    await render(<SignUpForm bedsOpen={false} {...props} />);
    await expect
      .element(page.getByRole("radiogroup", { name: copy.events.bed }).getByRole("radio", { name: copy.events.no }))
      .toHaveAttribute("aria-checked", "true");
  });

  it("says it's too late to book to someone who asked for a bed on a form opened before accommodation closed", async () => {
    await form([{ ok: false, reason: "invalid", fields: { bed: "closed" } }]);
    await choose(copy.events.bed, copy.events.yes);
    await send();
    await expect.element(page.getByText(copy.errors.bed.closed)).toBeVisible();
  });

  it("keeps nothing once the form is sent, or was sent before, and leaves out the lobby's answers once it's unticked", async () => {
    const { signUp, onSignedUp, onAlready } = await form([{ ok: false, reason: "already" }, SIGNED_UP]);
    await day("lobby").click();
    await choose(copy.lobby.uk, copy.events.yes);
    await page.getByLabelText(copy.lobby.postcode).fill("SW1A 1AA");
    await page.getByLabelText(copy.lobby.address).fill("1 High Street");
    await day("lobby").click();
    await expect.poll(() => readSignUpDraft()?.typed.address).toBe("1 High Street");
    await send();
    await expect.poll(() => onAlready.mock.calls).toHaveLength(1);
    expect(signUp.mock.calls[0][0]).toMatchObject({ days: [], postcode: "", address: "" });
    expect(readSignUpDraft()).toBeNull();

    await page.getByLabelText(copy.about.name).fill("Ali Khan");
    await expect.poll(() => readSignUpDraft()?.typed.name).toBe("Ali Khan");
    await send();
    await expect.poll(() => onSignedUp.mock.calls).toHaveLength(1);
    expect(readSignUpDraft()).toBeNull();
  });

  it("numbers its parts in order, whichever of them the answers bring", async () => {
    await form([]);
    const titles = () =>
      page
        .getByRole("heading", { level: 2 })
        .all()
        .map((heading) => heading.element().textContent);
    expect(titles()).toEqual([
      `1${copy.events.title}`,
      `2${copy.about.title}`,
      `3${copy.taking.title}`,
      `4${copy.march.title}`,
    ]);
    await day("lobby").click();
    await choose(copy.events.bed, copy.events.yes);
    expect(titles()).toEqual([
      `1${copy.events.title}`,
      `2${copy.about.title}`,
      `3${copy.lobby.title}`,
      `4${copy.more.title}`,
      `5${copy.taking.title}`,
      `6${copy.march.title}`,
    ]);
    await day("lobby").click();
    expect(titles()).toEqual([
      `1${copy.events.title}`,
      `2${copy.about.title}`,
      `3${copy.more.title}`,
      `4${copy.taking.title}`,
      `5${copy.march.title}`,
    ]);
  });

  it("says what to note in a paragraph each, its first words in bold", async () => {
    await form([]);
    const [filming, food] = copy.about.notes;
    const boldOf = (note: string) => markedPieces(note).find((piece) => piece.as === "bold")!.words;
    const bold = page.getByText(boldOf(filming), { exact: true }).element();
    expect(bold.tagName).toBe("STRONG");
    expect(bold.parentElement!.textContent).toBe(unmarked(filming));
    expect(bold.parentElement!.tagName).toBe("P");
    expect(page.getByText(boldOf(food), { exact: true }).element().parentElement!.textContent).toBe(
      "Food may not be provided at every session, so please bring your own lunch and snacks.",
    );
  });

  it("asks whether to keep them in the loop straight after their mobile number", async () => {
    await form([]);
    const consent = page.getByRole("checkbox", { name: copy.consent }).element();
    const phone = page.getByLabelText(copy.about.phone).element();
    const access = page.getByLabelText(/access needs/).element();
    expect(phone.compareDocumentPosition(consent) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(consent.compareDocumentPosition(access) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("asks everyone Yes or No to the march, neither chosen, in the last part, below Taking part", async () => {
    const { signUp } = await form([{ ok: false, reason: "invalid", fields: { march: "missing" } }, SIGNED_UP]);
    const march = page.getByRole("radiogroup", { name: MARCH });
    for (const answer of [copy.events.yes, copy.events.no])
      await expect.element(march.getByRole("radio", { name: answer })).toHaveAttribute("aria-checked", "false");
    const taking = page.getByRole("region", { name: copy.taking.title }).element();
    expect(taking.compareDocumentPosition(march.element()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(page.getByRole("region", { name: copy.march.title }).element().contains(march.element())).toBe(true);
    await expect.element(page.getByText(copy.march.hint)).toBeVisible();
    // The march's own page, in a new tab, so the form isn't lost.
    const link = page.getByRole("link", { name: partWords(copy.march.question, "march") });
    await expect.element(link).toHaveAttribute("href", "/demonstrations/march-to-freeze-ai-mar-27");
    await expect.element(link).toHaveAttribute("target", "_blank");
    // Sent without an answer, the form says so, until they choose one.
    await send();
    await expect.element(page.getByText(copy.errors.march, { exact: true })).toBeVisible();
    await choose(MARCH, copy.events.yes);
    expect(page.getByText(copy.errors.march, { exact: true }).query()).toBeNull();
    await send();
    await expect
      .poll(() => signUp.mock.calls.map(([input]) => (input as { march: string }).march))
      .toEqual(["", "yes"]);
  });

  it("asks the questions about them only of someone who asks for a bed", async () => {
    const { signUp } = await form([SIGNED_UP]);
    const more = () => page.getByRole("heading", { name: copy.more.title }).query();
    expect(more()).toBeNull();
    await choose(copy.events.bed, copy.events.yes);
    expect(more()).not.toBeNull();

    await choose(copy.more.adult, copy.events.yes);
    await page.getByLabelText(copy.more.involved).fill("I flyer.");
    await page.getByLabelText(copy.more.concerned).fill("Loss of control.");
    await page.getByLabelText(copy.more.why).fill("To learn.");
    await send();
    await expect
      .poll(() => signUp.mock.calls)
      .toEqual([
        [
          expect.objectContaining({
            bed: "yes",
            adult: "yes",
            involved: "I flyer.",
            concerned: "Loss of control.",
            why: "To learn.",
          }),
        ],
      ]);
  });

  it("tells someone under 18 that a bed isn't for them, as soon as they say so", async () => {
    await form([]);
    await choose(copy.events.bed, copy.events.yes);
    expect(page.getByText(copy.more.under18).query()).toBeNull();
    await choose(copy.more.adult, copy.events.no);
    await expect.element(page.getByText(copy.more.under18)).toBeVisible();
    await choose(copy.more.adult, copy.events.yes);
    expect(page.getByText(copy.more.under18).query()).toBeNull();
  });

  it("says what's wrong under each answer the server refuses, and marks its box", async () => {
    await form([
      {
        ok: false,
        reason: "invalid",
        fields: {
          days: "missing",
          bed: "missing",
          name: "check",
          email: "invalid",
          phone: "missing",
          postcode: "missing",
          address: "check",
          access: "long",
          conduct: "missing",
          adult: "missing",
          involved: "missing",
          concerned: "long",
          why: "missing",
          march: "missing",
        },
      },
    ]);
    await choose(copy.events.bed, copy.events.yes);
    await day("lobby").click();
    await choose(copy.lobby.uk, copy.events.yes);
    await send();
    await expect.element(page.getByRole("alert")).toHaveTextContent(copy.errors.fix);
    for (const words of [
      copy.errors.days,
      copy.errors.bed.missing,
      copy.errors.name.check,
      copy.errors.email.invalid,
      copy.errors.phone.missing,
      copy.errors.postcode.missing,
      copy.errors.address.check,
      copy.errors.conduct,
      copy.errors.adult,
      copy.errors.march,
    ])
      await expect.element(page.getByText(words, { exact: true })).toBeVisible();
    // Two answers missing, and two too long: their access needs, and one of the questions about them.
    expect(page.getByText(copy.errors.answer.missing, { exact: true }).all()).toHaveLength(2);
    const long = [...new Set([copy.errors.access, copy.errors.answer.long])];
    expect(long.flatMap((words) => page.getByText(words, { exact: true }).all())).toHaveLength(2);
    for (const label of [copy.about.name, copy.about.email, copy.about.phone, copy.lobby.postcode, copy.more.why])
      await expect.element(page.getByLabelText(label)).toHaveAttribute("aria-invalid", "true");
    // Once they answer whether they're 18, it no longer asks them to.
    await choose(copy.more.adult, copy.events.yes);
    expect(page.getByText(copy.errors.adult, { exact: true }).query()).toBeNull();
  });

  it("says why a form couldn't be sent, and can be sent again", async () => {
    const { signUp, onAlready } = await form([
      { ok: false, reason: "spam-failed" },
      { ok: false, reason: "not-open" },
      new Error("offline"),
      { ok: false, reason: "already" },
    ]);
    const alert = page.getByRole("alert");
    expect(alert.query()).toBeNull();
    await send();
    await expect.element(alert).toHaveTextContent(spamCheckCopy.refused["spam-failed"]);
    await send();
    await expect.element(alert).toHaveTextContent(copy.notOpen);
    await send();
    await expect.element(alert).toHaveTextContent(copy.errors.failed);
    // The site is told of what the browser threw.
    expect(takeReported()).toHaveLength(1);
    await send();
    await expect.poll(() => onAlready.mock.calls).toHaveLength(1);
    expect(signUp).toHaveBeenCalledTimes(4);
  });

  it("sends the spam check's token, and checks again after a refusal", async () => {
    fakeTurnstile("token-1");
    const { signUp } = await form([{ ok: false, reason: "spam-failed" }, SIGNED_UP], "site");
    await expect.poll(() => checks).toBe(1);
    fakeTurnstile("token-2");
    await send();
    await expect.element(page.getByRole("alert")).toHaveTextContent(spamCheckCopy.refused["spam-failed"]);
    expect(signUp.mock.calls[0][0]).toMatchObject({ turnstileToken: "token-1" });
    // Its tokens are single use, so the check is drawn again for the next send.
    await expect.poll(() => checks).toBe(2);
    await send();
    await expect.poll(() => signUp.mock.calls[1]?.[0]).toMatchObject({ turnstileToken: "token-2" });
  });

  it("says it's signing up while the form is on its way, and can't be sent twice", async () => {
    let finish: (result: PauseConSignupResult) => void = () => {};
    const signUp = vi.fn(() => new Promise<PauseConSignupResult>((resolve) => (finish = resolve)));
    await render(<SignUpForm bedsOpen signUp={signUp} onSignedUp={() => {}} onAlready={() => {}} />);
    await send();
    const button = page.getByRole("button", { name: copy.submitting });
    await expect.element(button).toBeDisabled();
    finish(SIGNED_UP);
    await expect.element(page.getByRole("button", { name: copy.submit })).toBeEnabled();
  });
});
