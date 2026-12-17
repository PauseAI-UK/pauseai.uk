import { PAUSEAI_UK_ORGANISATION, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { expect, it } from "vitest";
import type { ContactPermission } from "./contact-permissions";
import {
  choiceKey,
  hold,
  isNumber,
  numberHolds,
  hasLumaCard,
  settingsCards,
  settingsTopics,
  topicAnswers,
  type SettingsView,
} from "./settings-view";

const AT = new Date("2026-11-02T10:00:00Z");
const JANE = "jane@example.com";
const PHONE = "+447700900123";

const answer = (fields: Partial<ContactPermission>): ContactPermission => ({
  topic: "newsletter",
  way: "email",
  channel: "email",
  address: JANE,
  send: "yes",
  reason: "asked",
  at: AT,
  source: "march-2026-11",
  ...fields,
});

const view = (answers: ContactPermission[], numbers: string[] = []): SettingsView => ({
  address: JANE,
  numbers,
  onLuma: false,
  answers,
  hold: hold(answers),
});

const UK = PAUSEAI_UK_ORGANISATION.consent;

it("finds what holds all an address's email: a block, “Do not email” or “No bulk emails”, by email only", () => {
  expect(hold([answer({})])).toBeNull();
  expect(hold([answer({ way: "text", send: "no", reason: "do-not-sms" })])).toBeNull();
  expect(hold([answer({ send: "no", reason: "no-bulk-email", source: "civicrm" })])).toEqual({
    kind: "no-bulk",
    at: AT,
    source: "civicrm",
    everything: false,
  });
  expect(hold([answer({ send: "no", reason: "do-not-email" })])?.kind).toBe("do-not-email");
  expect(hold([answer({ send: "no", reason: "blocked", source: "hard" })])?.kind).toBe("blocked");
});

it("gives Updates and Volunteering a box by email, and by text and call where each goes by them and there's a number", () => {
  const topics = settingsTopics(
    view(
      [
        answer({}),
        answer({ way: "text", channel: "phone", address: PHONE }),
        answer({ topic: "volunteering", way: "email", send: "no", reason: "unsubscribed", source: "link" }),
      ],
      [PHONE],
    ),
    UK,
  );
  expect(topics.map((t) => [t.topic, t.boxes.map((b) => `${b.way}${b.on ? "+" : "-"}`)])).toEqual([
    ["newsletter", ["email+", "text+"]],
    ["volunteering", ["email-", "text-", "call-"]],
  ]);
  expect(topics[0].why).toMatchObject({ way: "email", reason: "asked" });
  expect(topics[1].why).toMatchObject({ reason: "unsubscribed" });
  expect(settingsTopics(view([]), UK)[1].why).toBeNull();
  expect(settingsTopics(view([answer({})]), UK)[0].boxes.map((b) => b.way)).toEqual(["email"]);
});

it("counts Updates where the newsletter says yes, or else events does, for each way and address", () => {
  const newsletterNo = answer({ send: "no", reason: "unsubscribed", source: "link" });
  const lumaYes = answer({ topic: "events", reason: "following", source: "luma" });
  const lumaText = answer({ topic: "events", way: "text", channel: "phone", address: PHONE, source: "luma" });
  const lumaNo = answer({ topic: "events", way: "text", channel: "phone", address: PHONE, send: "no" });
  const volunteer = answer({ topic: "volunteering" });
  // Events' yes stands in for the newsletter's no, and where the newsletter has no answer; events' no counts for nothing.
  expect(topicAnswers(view([newsletterNo, lumaYes, lumaText, volunteer]), "newsletter")).toEqual([lumaYes, lumaText]);
  expect(topicAnswers(view([newsletterNo, lumaNo]), "newsletter")).toEqual([newsletterNo]);
  // The newsletter's own yes stays its own.
  expect(topicAnswers(view([answer({}), lumaYes]), "newsletter")).toEqual([answer({})]);
  expect(topicAnswers(view([answer({}), lumaYes, volunteer]), "volunteering")).toEqual([volunteer]);
  const topics = settingsTopics(view([newsletterNo, lumaYes]), UK);
  expect(topics[0].boxes).toEqual([{ way: "email", on: true, locked: false }]);
  expect(topics[0].why).toBe(lumaYes);
});

it("gives a number's page no email boxes", () => {
  const number = { ...view([answer({ way: "text", channel: "phone", address: PHONE })], [PHONE]), address: PHONE };
  expect(isNumber(PHONE)).toBe(true);
  expect(isNumber(JANE)).toBe(false);
  expect(settingsTopics(number, UK).map((t) => t.boxes.map((b) => b.way))).toEqual([["text"], ["text", "call"]]);
});

it("explains a number's topic by its text's answer, else its call's, as it has no email's", () => {
  const no = (topic: "newsletter" | "volunteering", way: "text" | "call") =>
    answer({ topic, way, channel: "phone", address: PHONE, send: "no", reason: "unsubscribed", source: "whatsapp" });
  const number = (answers: ContactPermission[]) => ({ ...view(answers, [PHONE]), address: PHONE });
  expect(settingsTopics(number([no("volunteering", "call")]), UK).map((t) => t.why?.way ?? null)).toEqual([
    null,
    "call",
  ]);
  expect(
    settingsTopics(number([no("newsletter", "call"), no("newsletter", "text")]), UK).map((t) => t.why?.way ?? null),
  ).toEqual(["text", null]);
});

it("explains a topic by its email's yes, else a number's yes, and locks email while all of it is held", () => {
  const held = settingsTopics(
    view(
      [
        answer({ send: "no", reason: "no-bulk-email", source: "civicrm" }),
        answer({ way: "text", channel: "phone", address: PHONE }),
      ],
      [PHONE],
    ),
    UK,
  );
  expect(held[0].boxes).toEqual([
    { way: "email", on: false, locked: true },
    { way: "text", on: true, locked: false },
  ]);
  expect(held[0].why).toMatchObject({ way: "text", send: "yes" });
  expect(choiceKey("events", "text")).toBe("events:text");
});

it("finds the ways PauseAI Global stops to every number, and locks their boxes", () => {
  const OTHER = "+447700900456";
  const noSms = (address: string) =>
    answer({ way: "text", channel: "phone", address, send: "no", reason: "do-not-sms" });
  const noPhone = answer({ way: "call", channel: "phone", address: PHONE, send: "no", reason: "do-not-phone" });
  expect(numberHolds(view([noSms(PHONE)]))).toEqual([]);
  expect(numberHolds(view([noSms(PHONE), noPhone], [PHONE]))).toEqual(["text", "call"]);
  // A second number without it can still be texted.
  expect(numberHolds(view([noSms(PHONE)], [PHONE, OTHER]))).toEqual([]);
  expect(numberHolds(view([noSms(PHONE), noSms(OTHER)], [PHONE, OTHER]))).toEqual(["text"]);
  expect(settingsTopics(view([noSms(PHONE)], [PHONE]), UK)[1].boxes).toEqual([
    { way: "email", on: false, locked: false },
    { way: "text", on: false, locked: true },
    { way: "call", on: false, locked: false },
  ]);
});

it("gives Safe AI Alliance US its Updates alone, which has its events too, by email and text, and Luma's card, as PauseAI UK has", () => {
  const alliance = ALLIANCE_ORGANISATION.consent;
  expect(settingsCards(alliance)).toEqual(["newsletter"]);
  expect(settingsCards(UK)).toEqual(["newsletter", "volunteering"]);
  expect(hasLumaCard(UK)).toBe(true);
  expect(hasLumaCard(alliance)).toBe(true);
  expect(hasLumaCard({ ...alliance, ways: { ...alliance.ways, events: [] } })).toBe(false);
  const topics = settingsTopics(view([answer({}), answer({ topic: "volunteering" })], [PHONE]), alliance);
  expect(topics.map((t) => [t.topic, t.boxes.map((b) => b.way)])).toEqual([["newsletter", ["email", "text"]]]);
});
