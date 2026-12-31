import { ALLIANCE_HOST } from "@/lib/site-hosts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FORMS } from "@/lib/supporters/forms";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION, type Organisation } from "@/lib/organisations";
import { emailSettingsCopy as copy } from "@/lib/content/email-settings";
import { spamCheckCopy, type SpamReason } from "@/lib/content/spam-check";
import { refused } from "@/lib/form-result";
import { LUMA_CHOICE, LUMA_OFFERED, type SettingsView } from "@/lib/supporters/settings-view";
import EmailSettings, { type SettingsActions } from "./EmailSettings";
import {
  exampleBlocked,
  exampleDoNotEmail,
  exampleNoBulk,
  exampleNumber,
  exampleNumberHolds,
  exampleOnlyLuma,
  exampleChanged,
  exampleSaved,
  exampleSettings,
  exampleStopped,
  exampleUnsubscribed,
  exampleVolunteer,
} from "./EmailSettings.examples";
import SettingsStart from "./SettingsStart";

const fields = (form: FormData) => [...form.entries()];
const UK = PAUSEAI_UK_ORGANISATION.consent;

/** Actions that each give `next`, a save with the boxes as its form has them, and record their forms. */
function actions(next: SettingsView | null = exampleSettings) {
  return {
    save: vi.fn<SettingsActions["save"]>(async (form) => exampleChanged(next && exampleSaved(next, form, UK))),
    lift: vi.fn<SettingsActions["lift"]>(async () => exampleChanged(next)),
    stopAll: vi.fn<SettingsActions["stopAll"]>(async () => exampleChanged(next)),
    unsubscribe: vi.fn<SettingsActions["unsubscribe"]>(async () => ({ ok: true, done: true, view: next })),
    resend: vi.fn<SettingsActions["resend"]>(async () => {}),
  } satisfies SettingsActions;
}

async function show(
  view: SettingsView | null,
  unsubscribe: ("newsletter" | "volunteering")[] | null = null,
  done = actions(),
  organisation: Organisation = PAUSEAI_UK_ORGANISATION,
) {
  await render(
    <EmailSettings
      organisation={organisation}
      opened={{ kind: unsubscribe ? "copy" : "link", token: "tok" }}
      unsubscribe={unsubscribe}
      initial={view}
      actions={done}
    />,
  );
  return done;
}

/** A card by its topic: PauseAI UK Updates, the newsletter; Volunteering; or Luma's own emails, events. */
const card = (topic: "newsletter" | "events" | "volunteering") =>
  page.getByRole("group", { name: copy.topics[topic]("PauseAI UK"), exact: false });

/** A topic's why: its bubble's, for a phone, first; then as a wide screen shows it under its boxes. */
const whys = (topic: "newsletter" | "events" | "volunteering", reason: string) =>
  card(topic).getByText(`${copy.why.yes} ${reason}`);
const why = (topic: "newsletter" | "events" | "volunteering", reason: string) => whys(topic, reason).last();

const wide = () => page.viewport(1280, 800);
const phone = () => page.viewport(390, 800);

beforeEach(wide);

describe("EmailSettings", () => {
  it("shows Updates and Volunteering with their boxes, what each is, and why, Luma's for someone on it, and the address alone", async () => {
    await show(exampleSettings);
    await expect.element(page.getByRole("heading", { level: 1, name: copy.settings.title })).toBeVisible();
    await expect.element(page.getByText(exampleSettings.address)).toBeVisible();
    await expect.element(card("newsletter").getByRole("checkbox", { name: copy.ways.email })).toBeChecked();
    await expect.element(card("newsletter").getByRole("checkbox", { name: copy.ways.text })).toBeChecked();
    await expect.element(card("volunteering").getByRole("checkbox", { name: copy.ways.call })).toBeVisible();
    // On our Luma calendar: its own card last, one box, ticked, and what it is.
    expect(
      card("volunteering").element().compareDocumentPosition(card("events").element()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await expect.element(card("events").getByRole("checkbox")).toBeChecked();
    await expect.element(card("events").getByRole("checkbox")).toHaveAttribute("value", LUMA_CHOICE);
    await expect.element(card("events").getByText(copy.about.events)).toBeVisible();
    // Why, always under the boxes on a wide screen; that they never asked, where there's no answer.
    await expect.element(why("newsletter", FORMS["march-2026-11"].yesToThem)).toBeVisible();
    await expect.element(why("volunteering", copy.why.unasked)).toBeVisible();
    await expect
      .element(card("newsletter").getByRole("button", { name: copy.why.ask, includeHidden: true }))
      .not.toBeVisible();
    // Its numbers aren't named, as the link doesn't prove they're theirs.
    await expect.element(page.getByText("07700 900123", { exact: false })).not.toBeInTheDocument();
    // PauseAI Global's emails open, with how to stop them all.
    await expect.element(page.getByText(copy.global.stopAll, { exact: false }).first()).toBeVisible();
  });

  it("on a phone, gives why in a bubble its “?” opens, and shows PauseAI Global's emails open", async () => {
    await show(exampleSettings);
    await phone();
    const reason = FORMS["march-2026-11"].yesToThem;
    await expect.element(why("newsletter", reason)).not.toBeVisible();
    await card("newsletter").getByRole("button", { name: copy.why.ask }).click();
    await expect.element(whys("newsletter", reason).first()).toBeVisible();
    await expect.element(page.getByText(copy.global.body, { exact: false })).toBeVisible();
  });

  it("says a change wasn't saved when saving it fails, puts its box back, and saves the next one", async () => {
    const done = await show(exampleSettings);
    // What a Server Action rejects with when the server threw: a digest, so the site isn't told of it again.
    done.save.mockRejectedValueOnce(
      Object.assign(new Error("An error occurred in the Server Components render."), { digest: "1" }),
    );
    const box = card("volunteering").getByRole("checkbox", { name: copy.ways.email });
    await box.click();
    await expect.element(card("volunteering").getByRole("status")).toHaveTextContent(copy.settings.failed);
    // As it's saved, not as it was clicked, so trying again is one click.
    await expect.element(box).not.toBeChecked();
    await box.click();
    await expect.element(card("volunteering").getByRole("status")).toHaveTextContent(copy.settings.saved);
    await expect.element(box).toBeChecked();
  });

  it("saves each box as it's changed, with whose page it is, and says so under its topic", async () => {
    const done = await show(exampleSettings);
    // Slow to answer, so it says it's saving meanwhile.
    let answer = () => {};
    done.save.mockImplementationOnce(
      (form) =>
        new Promise((resolve) => (answer = () => resolve(exampleChanged(exampleSaved(exampleSettings, form, UK))))),
    );
    await card("volunteering").getByRole("checkbox", { name: copy.ways.email }).click();
    await expect.element(card("volunteering").getByRole("status")).toHaveTextContent(copy.settings.saving);
    answer();
    await expect.element(card("volunteering").getByRole("status")).toHaveTextContent(copy.settings.saved);
    expect(fields(done.save.mock.calls[0][0])).toEqual([
      ["kind", "link"],
      ["token", "tok"],
      ["choice", "newsletter:email"],
      ["choice", "newsletter:text"],
      ["choice", "volunteering:email"],
      // That the page drew Luma's box, then the box, ticked.
      ["choice", LUMA_OFFERED],
      ["choice", LUMA_CHOICE],
    ]);
    // The next change saves too, with the first kept, and says so under its own topic.
    await card("newsletter").getByRole("checkbox", { name: copy.ways.text }).click();
    await vi.waitFor(() => expect(done.save).toHaveBeenCalledTimes(2));
    expect(fields(done.save.mock.calls[1][0])).not.toContainEqual(["choice", "newsletter:text"]);
    expect(fields(done.save.mock.calls[1][0])).toContainEqual(["choice", "volunteering:email"]);
    await expect.element(card("newsletter").getByRole("status")).toHaveTextContent(copy.settings.saved);
    await expect.element(card("volunteering").getByText(copy.settings.saved)).not.toBeInTheDocument();
    // Saved only once every save is: a change made while another saves says Saving till both are.
    let first = () => {};
    done.save.mockImplementationOnce(
      (form) =>
        new Promise((resolve) => (first = () => resolve(exampleChanged(exampleSaved(exampleSettings, form, UK))))),
    );
    await card("volunteering").getByRole("checkbox", { name: copy.ways.text }).click();
    await card("newsletter").getByRole("checkbox", { name: copy.ways.text }).click();
    await expect.element(card("newsletter").getByRole("status")).toHaveTextContent(copy.settings.saving);
    first();
    await vi.waitFor(() => expect(done.save).toHaveBeenCalledTimes(4));
    await expect.element(card("newsletter").getByRole("status")).toHaveTextContent(copy.settings.saved);
    await expect.element(card("volunteering").getByRole("checkbox", { name: copy.ways.email })).toBeChecked();
  });

  it("takes them off our Luma calendar by its box, which then can't be ticked again, and says why", async () => {
    const done = await show(exampleSettings);
    done.save.mockResolvedValueOnce(exampleChanged({ ...exampleSettings, onLuma: false }));
    await expect.element(card("events").getByText(copy.lumaOff.body, { exact: false })).not.toBeInTheDocument();
    // While they're on it, why, as a topic's card says it.
    await expect.element(why("events", copy.why.reasons.following())).toBeVisible();
    await card("events").getByRole("checkbox").click();
    // Sent as drawn but unticked, which is what takes them off.
    expect(fields(done.save.mock.calls[0][0])).toContainEqual(["choice", LUMA_OFFERED]);
    expect(fields(done.save.mock.calls[0][0])).not.toContainEqual(["choice", LUMA_CHOICE]);
    await expect.element(card("events").getByRole("status")).toHaveTextContent(copy.settings.saved);
    // Only Luma can put them back on, so the box is locked, unticked, with how.
    await expect.element(card("events").getByRole("checkbox")).toBeDisabled();
    await expect.element(card("events").getByRole("checkbox")).not.toBeChecked();
    await expect.element(card("events").getByText(copy.lumaOff.body, { exact: false })).toBeVisible();
    await expect
      .element(card("events").getByRole("link", { name: copy.lumaOff.link }))
      .toHaveAttribute("href", PAUSEAI_UK_ORGANISATION.lumaCalendar);
    await expect
      .element(card("events").getByText(copy.why.reasons.following(), { exact: false }))
      .not.toBeInTheDocument();
  });

  it("says a yes from PauseAI Global's volunteering list was given on joining", async () => {
    await show(exampleVolunteer);
    await expect.element(why("volunteering", copy.why.reasons.volunteered())).toBeVisible();
  });

  it("offers a fresh link when a change finds the page's link has run out", async () => {
    await show(exampleSettings, null, actions(null));
    await page.getByRole("button", { name: copy.stopAll.button }).click();
    await expect.element(page.getByRole("heading", { name: copy.expired.title })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.expired.button })).toBeVisible();
  });

  it("stops everything", async () => {
    const done = await show(exampleSettings, null, actions(exampleStopped));
    await page.getByRole("button", { name: copy.stopAll.button }).click();
    await expect.element(page.getByRole("heading", { name: copy.stopped.title })).toHaveFocus();
    await expect.element(page.getByRole("button", { name: copy.stopped.button })).toBeVisible();
    // Off our Luma calendar now: its card stays, as the page opened with it, unticked and held with the rest.
    await expect.element(card("events").getByRole("checkbox")).not.toBeChecked();
    await expect.element(card("events").getByRole("checkbox")).toBeDisabled();
    expect(fields(done.stopAll.mock.calls[0][0])).toEqual([
      ["kind", "link"],
      ["token", "tok"],
    ]);
  });

  it("holds email under “No bulk emails”, which they can lift, and offers no Stop everything", async () => {
    const done = await show(exampleNoBulk, null, actions(exampleSettings));
    await expect.element(page.getByText(copy.noBulk.body("PauseAI UK"))).toBeVisible();
    await expect.element(page.getByRole("heading", { name: copy.noBulk.title })).not.toHaveFocus();
    await expect.element(card("newsletter").getByRole("checkbox", { name: copy.ways.email })).toBeDisabled();
    await expect.element(card("newsletter").getByRole("checkbox", { name: copy.ways.text })).toBeEnabled();
    await expect.element(page.getByRole("button", { name: copy.stopAll.button })).not.toBeInTheDocument();
    await expect.element(page.getByText(copy.global.stopAll, { exact: false })).not.toBeInTheDocument();
    await page.getByRole("button", { name: copy.noBulk.button }).click();
    await expect.element(page.getByRole("heading", { name: copy.noBulk.title })).not.toBeInTheDocument();
    await expect.element(page.getByRole("heading", { level: 1, name: copy.settings.title })).toHaveFocus();
    expect(done.lift).toHaveBeenCalledOnce();
  });

  it("says what holds it when only PauseAI Global can lift it, and how to contact them", async () => {
    await show(exampleDoNotEmail);
    await expect.element(page.getByRole("heading", { name: copy.doNotEmail.title })).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.noBulk.button })).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: copy.onlyGlobal.link }))
      .toHaveAttribute("href", copy.onlyGlobal.url);
    await expect.element(page.getByText(copy.numbersStill, { exact: false })).toBeVisible();
    await expect.element(why("newsletter", FORMS["paper-signup"].yesToThem)).toBeVisible();
  });

  it("says an address is blocked, and how to ask us to lift it", async () => {
    await show(exampleBlocked);
    await expect.element(page.getByRole("heading", { name: copy.blocked.title })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "hello@pauseai.uk" }))
      .toHaveAttribute("href", "mailto:hello@pauseai.uk");
    // Texts and calls go unmentioned for someone without a number.
    await expect.element(page.getByText(copy.numbersStill, { exact: false })).not.toBeInTheDocument();
    await show({ ...exampleBlocked, numbers: ["+447700900123"] });
    await expect.element(page.getByText(copy.numbersStill, { exact: false })).toBeVisible();
  });

  it("locks texts and calls where PauseAI Global stops them to every number, and says so", async () => {
    // Both, in one box.
    await show(exampleNumberHolds);
    await expect.element(page.getByRole("heading", { name: copy.doNotTextOrCall.title })).toBeVisible();
    await expect.element(page.getByRole("heading", { name: copy.doNotText.title })).not.toBeInTheDocument();
    await expect.element(card("volunteering").getByRole("checkbox", { name: copy.ways.text })).toBeDisabled();
    await expect.element(card("volunteering").getByRole("checkbox", { name: copy.ways.call })).toBeDisabled();
    await expect.element(card("volunteering").getByRole("checkbox", { name: copy.ways.email })).toBeEnabled();
    // Each alone.
    const [email, text, call] = exampleNumberHolds.answers;
    await show({ ...exampleNumberHolds, answers: [email, text] });
    await expect.element(page.getByRole("heading", { name: copy.doNotText.title })).toBeVisible();
    await show({ ...exampleNumberHolds, answers: [email, call] });
    await expect.element(page.getByRole("heading", { name: copy.doNotCall.title })).toBeVisible();
  });

  it("from an email's link: its button first, then what it did, and that the rest is below", async () => {
    // After it, a no to Updates, and so to events, by email; still on our Luma calendar, which the link leaves alone.
    const [unsubscribed] = exampleUnsubscribed.answers;
    const after = { ...exampleUnsubscribed, answers: [unsubscribed, { ...unsubscribed, topic: "events" as const }] };
    const done = await show(exampleSettings, ["newsletter"], actions(after));
    await expect
      .element(page.getByRole("heading", { name: copy.unsubscribe.title(copy.inSentence.newsletter("PauseAI UK")) }))
      .toBeVisible();
    await page.getByRole("button", { name: copy.unsubscribe.button }).click();
    await expect
      .element(page.getByRole("heading", { name: copy.unsubscribe.done(copy.inSentence.newsletter("PauseAI UK")) }))
      .toHaveFocus();
    await expect.element(page.getByText(`${copy.unsubscribe.doneBody()} ${copy.unsubscribe.below}`)).toBeVisible();
    expect(fields(done.unsubscribe.mock.calls[0][0])).toEqual([
      ["kind", "copy"],
      ["token", "tok"],
    ]);
    await expect.element(why("newsletter", copy.why.reasons.unsubscribed(copy.sourceWords("link")))).toBeVisible();
    await expect.element(card("newsletter").getByRole("checkbox", { name: copy.ways.email })).not.toBeChecked();
    await expect.element(card("events").getByRole("checkbox")).toBeChecked();
  });

  it("from an email's link to what they don't get already, for whatever reason: that they're not subscribed", async () => {
    await show(exampleUnsubscribed, ["newsletter"]);
    await expect
      .element(page.getByRole("heading", { name: copy.unsubscribe.off(copy.inSentence.newsletter("PauseAI UK")) }))
      .not.toHaveFocus();
    await expect.element(page.getByText(copy.unsubscribe.offBelow)).toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.unsubscribe.button })).not.toBeInTheDocument();
  });

  it("from an email's link: its box goes once anything below is changed, as what it says may no longer be so", async () => {
    await show(exampleSettings, ["newsletter"]);
    const question = page.getByRole("heading", {
      name: copy.unsubscribe.title(copy.inSentence.newsletter("PauseAI UK")),
    });
    await expect.element(question).toBeVisible();
    await card("events").getByRole("checkbox").click();
    await expect.element(question).not.toBeInTheDocument();
  });

  it("from an Updates email's link, to someone on our Luma calendar who said no to Updates before: its button", async () => {
    await show(exampleOnlyLuma, ["newsletter"]);
    await expect
      .element(page.getByRole("heading", { name: copy.unsubscribe.title(copy.inSentence.newsletter("PauseAI UK")) }))
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.unsubscribe.button })).toBeVisible();
  });

  it("from an email's link with a list they still get: its button", async () => {
    await show(exampleUnsubscribed, ["volunteering"]);
    await expect
      .element(page.getByRole("heading", { name: copy.unsubscribe.title(copy.inSentence.volunteering()) }))
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: copy.unsubscribe.button })).toBeVisible();
  });

  it("from an old email's link: its button still, a fresh link for the rest", async () => {
    const done = await show(null, ["newsletter"], actions(null));
    await expect
      .element(page.getByRole("heading", { name: copy.unsubscribe.title(copy.inSentence.newsletter("PauseAI UK")) }))
      .toBeVisible();
    await expect.element(page.getByRole("heading", { name: copy.pageExpired.title })).toBeVisible();
    await page.getByRole("button", { name: copy.unsubscribe.button }).click();
    await expect.element(page.getByText(copy.unsubscribe.doneBody())).toBeVisible();
    await page.getByRole("button", { name: copy.expired.button }).click();
    await expect.element(page.getByText(copy.expired.sent)).toHaveFocus();
    expect(done.resend).toHaveBeenCalledOnce();
  });

  it("shows a number's page with its texts and calls alone: no email, PauseAI Global's emails or Stop everything", async () => {
    await render(
      <EmailSettings
        organisation={PAUSEAI_UK_ORGANISATION}
        opened={{ kind: "link", token: "tok", number: true }}
        unsubscribe={null}
        initial={exampleNumber}
        actions={actions()}
      />,
    );
    await expect.element(page.getByText(exampleNumber.address)).toBeVisible();
    await expect.element(card("newsletter").getByRole("checkbox", { name: copy.ways.text })).toBeChecked();
    await expect.element(card("volunteering").getByRole("checkbox", { name: copy.ways.call })).not.toBeChecked();
    // No Luma card: Luma's own emails go to an address.
    expect(card("events").elements()).toEqual([]);
    expect(page.getByRole("checkbox", { name: copy.ways.email }).elements()).toEqual([]);
    expect(page.getByRole("heading", { name: copy.global.title }).elements()).toEqual([]);
    expect(page.getByRole("heading", { name: copy.stopAll.title }).elements()).toEqual([]);
  });

  it("says how to stop texts, with no fresh link, for a number's link that's run out", async () => {
    await render(
      <EmailSettings
        organisation={PAUSEAI_UK_ORGANISATION}
        opened={{ kind: "link", token: "tok", number: true }}
        unsubscribe={null}
        initial={null}
        actions={actions()}
      />,
    );
    await expect.element(page.getByRole("heading", { name: copy.expired.title })).toBeVisible();
    await expect.element(page.getByText(copy.numberExpired)).toBeVisible();
    expect(page.getByRole("button", { name: copy.expired.button }).elements()).toEqual([]);
  });

  it("offers a fresh link for a link asked for that's run out", async () => {
    await show(null);
    await expect.element(page.getByRole("heading", { name: copy.expired.title })).toBeVisible();
    await expect.element(page.getByText(copy.expired.body)).toBeVisible();
  });

  it("explains a no by its words, and an answer whose reason is never a topic's why by nothing", async () => {
    await show({
      ...exampleSettings,
      numbers: [],
      answers: [
        { ...exampleSettings.answers[0], send: "no", reason: "declined" },
        { ...exampleSettings.answers[0], topic: "events", send: "no", reason: "not-following", source: "luma" },
        { ...exampleSettings.answers[0], topic: "volunteering", send: "no", reason: "not-following", source: "luma" },
      ],
    });
    await expect.element(why("newsletter", copy.why.reasons.declined(copy.sourceWords("march-2026-11")))).toBeVisible();
    // Events' no doesn't stand in for the newsletter's; Luma's card says why they get its messages.
    await expect.element(card("newsletter").getByRole("checkbox", { name: copy.ways.email })).not.toBeChecked();
    await expect.element(why("events", copy.why.reasons.following())).toBeVisible();
    // A reason the page has no words for: no why, and nothing to open on a phone.
    await expect.element(card("volunteering").getByText(copy.why.yes)).not.toBeInTheDocument();
    await expect.element(card("volunteering").getByRole("button", { name: copy.why.ask })).not.toBeInTheDocument();
  });

  it("says why for someone who left PauseAI, rather than that they never asked", async () => {
    await show({
      ...exampleSettings,
      numbers: [],
      answers: [{ ...exampleSettings.answers[0], send: "no", reason: "left", source: "civicrm" }],
    });
    await expect.element(why("newsletter", copy.why.reasons.left())).toBeVisible();
    await expect.element(why("newsletter", copy.why.unasked)).not.toBeInTheDocument();
  });
});

describe("SettingsStart", () => {
  it("asks for an address, then says a link is on its way if we have it", async () => {
    const ask = vi.fn(async (form: FormData) => ({ ok: true as const, sent: String(form.get("email")) }));
    await render(<SettingsStart name="PauseAI UK" ask={ask} days={7} />);
    await page.getByRole("textbox", { name: copy.start.label }).fill("jane.smith@example.com");
    await page.getByRole("button", { name: copy.start.button }).click();
    await expect.element(page.getByText(copy.sent.body("jane.smith@example.com", 7))).toBeVisible();
    await expect.element(page.getByRole("heading", { level: 1, name: copy.sent.title })).toHaveFocus();
  });

  it("says why it couldn't, and waits for Turnstile before it can send", async () => {
    const ask = vi.fn(async () => refused<SpamReason>("spam-wait"));
    await render(<SettingsStart name="PauseAI UK" ask={ask} days={7} />);
    await page.getByRole("textbox", { name: copy.start.label }).fill("jane.smith@example.com");
    await page.getByRole("button", { name: copy.start.button }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent(spamCheckCopy.refused["spam-wait"]);
    await render(<SettingsStart name="PauseAI UK" ask={ask} days={7} turnstileSiteKey="site" />);
    await expect.element(page.getByRole("button", { name: copy.start.button }).last()).toBeDisabled();
  });
});

describe("exampleSaved, the tests' and the gallery's save", () => {
  it("answers with each box as the form has it, and Luma's only where the page drew it", () => {
    const form = new FormData();
    form.append("choice", "volunteering:email");
    // No Luma box on the page: they stay on our calendar, though it isn't ticked.
    const saved = exampleSaved(exampleSettings, form, UK);
    expect(saved.onLuma).toBe(true);
    const sends = (topic: string) => saved.answers.filter((a) => a.topic === topic).map((a) => `${a.way} ${a.send}`);
    expect(sends("newsletter")).toEqual(["email no", "text no"]);
    expect(sends("volunteering")).toEqual(["email yes", "text no", "call no"]);
    // With the box drawn and unticked, they come off it.
    form.append("choice", LUMA_OFFERED);
    expect(exampleSaved(exampleSettings, form, UK).onLuma).toBe(false);
    form.append("choice", LUMA_CHOICE);
    expect(exampleSaved(exampleSettings, form, UK).onLuma).toBe(true);
  });
});

describe("EmailSettings at March to Freeze AI", () => {
  const alliance = (view: SettingsView | null, unsubscribe: "newsletter"[] | null = null) =>
    show(view, unsubscribe, actions(view), ALLIANCE_ORGANISATION);

  it("has its Updates, by its name, and Luma's card for someone on its calendar, linked to its own, but no PauseAI Global's emails or Stop everything", async () => {
    await alliance(exampleSettings);
    await expect
      .element(page.getByRole("group", { name: copy.topics.newsletter("March to Freeze AI"), exact: false }))
      .toBeVisible();
    await expect
      .element(page.getByRole("group", { name: copy.topics.volunteering(), exact: false }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("group", { name: copy.topics.events(), exact: false })).toBeVisible();
    await expect.element(page.getByText(copy.global.title)).not.toBeInTheDocument();
    await expect.element(page.getByText(copy.stopAll.title)).not.toBeInTheDocument();
  });

  it("names its Updates in the unsubscribe box, and its own address to write to when emails bounce", async () => {
    await alliance(exampleSettings, ["newsletter"]);
    await expect
      .element(page.getByText(copy.unsubscribe.title(copy.inSentence.newsletter("March to Freeze AI"))))
      .toBeVisible();
    await alliance(exampleBlocked);
    await expect
      .element(page.getByRole("link", { name: `hello@${ALLIANCE_HOST}` }))
      .toHaveAttribute("href", `mailto:hello@${ALLIANCE_HOST}`);
  });
});
