import { describe, expect, it } from "vitest";
import {
  examplePlace,
  exampleTemplate,
  exampleVariant,
} from "@/app/(staff)/staff/_components/broadcasts/BroadcastWriter.examples";
import { EMPTY_MAILING_DOC, type MailingDoc } from "@/lib/mailings/doc";
import {
  addVariant,
  changeParts,
  chooseTemplate,
  discard,
  editAsNew,
  FIRST_WRITING,
  letGo,
  partsOf,
  removeVariant,
  startNew,
  templateChoice,
  type WrittenText,
} from "./template-choice";

const words = (text: string): MailingDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const parts = (text: string) => ({ body: words(text), header: null, place: null, pictureId: null, buttons: [] });
const nothing: WrittenText = {
  title: "",
  body: EMPTY_MAILING_DOC,
  header: null,
  place: null,
  pictureId: null,
  buttons: [],
  textVersion: null,
};
const written = (text: string, more: Partial<WrittenText> = {}): WrittenText => ({
  ...nothing,
  ...parts(text),
  ...more,
});

// One with words for everyone, and one with other words for those going, whose default words are the first's.
const march = exampleTemplate(1, "March", {}, { body: words("The march is on Saturday.") });
const going = {
  ...exampleTemplate(2, "Going", { condition: "going" }),
  default: march.default,
  conditional: exampleVariant(20, "Going", { body: words("See you on Saturday.") }),
};
const templates = [march, going];
const approved = [march.default, going.conditional];
const onGoing = written("The march is on Saturday.", {
  textVersion: { condition: "going", ...parts("See you on Saturday.") },
});
const stored = { template: null, variant: null, textVersion: null };
const choice = (text: WrittenText, writing = {}, draft: Parameters<typeof templateChoice>[1] = stored) =>
  templateChoice(text, draft, templates, { ...FIRST_WRITING, ...writing });

describe("templateChoice", () => {
  it("has each approved variant once, though templates share it", () => {
    expect(choice(nothing).approved).toEqual(approved);
  });

  it("is nothing yet with nothing written, and a new template once New template is chosen, with nothing to lose", () => {
    expect(choice(nothing)).toMatchObject({ template: undefined, words: "none", writingNew: false, held: false });
    expect(choice(nothing, { newTab: true })).toMatchObject({ words: "new", writingNew: true, held: false });
  });

  it("is an approved template by its words, whole: both variants, and who the conditional one is for", () => {
    expect(choice(written("The march is on Saturday."))).toMatchObject({
      template: march,
      words: "chosen",
      toSubmit: 0,
    });
    expect(choice(onGoing)).toMatchObject({ template: going, words: "chosen", toSubmit: 0 });
    const forOthers = { ...onGoing, textVersion: { ...onGoing.textVersion!, condition: "local-group" } };
    expect(choice(forOthers)).toMatchObject({ template: undefined, writingNew: true });
  });

  it("is the one chosen, or else the draft's own, where templates have the same words", () => {
    const twin = { ...march, id: 3 };
    const third = { ...march, id: 4 };
    const of = (templateId: number | undefined, own: number | null) =>
      templateChoice(
        written("The march is on Saturday.", { templateId }),
        { ...stored, template: own === null ? null : { id: own, name: "March", condition: null, listed: true } },
        [march, twin, third],
        FIRST_WRITING,
      ).template?.id;
    expect(of(3, 4)).toBe(3);
    expect(of(undefined, 4)).toBe(4);
    expect(of(undefined, null)).toBe(1);
  });

  it("frees an approved template's words while it's edited as new", () => {
    const text = written("The march is on Saturday.");
    expect(choice(text).stands.except.fixed).toBe(true);
    expect(choice(text, { editing: true })).toMatchObject({ template: undefined, writingNew: true, toSubmit: 0 });
    expect(choice(text, { editing: true }).stands.except.fixed).toBe(false);
  });

  it("holds the dropdown once a new template has a name, words, a header, buttons or a conditional variant", () => {
    const held = (more: Partial<WrittenText>) => choice({ ...nothing, ...more }, { newTab: true }).held;
    expect(held({ title: "Rain" })).toBe(true);
    expect(held({ body: words("Rain on Saturday.") })).toBe(true);
    expect(held({ header: "image" })).toBe(true);
    expect(held({ buttons: [{ text: "Yes" }] })).toBe(true);
    expect(held({ textVersion: { condition: "going", ...parts("") } })).toBe(true);
  });

  it("sends each variant with new words for approval, but one for both when they're the same", () => {
    const both = (own: string, version: string) =>
      choice(written(own, { textVersion: { condition: "going", ...parts(version) } })).toSubmit;
    expect(choice(written("Rain on Saturday.")).toSubmit).toBe(1);
    expect(both("Rain on Saturday.", "Bring a coat.")).toBe(2);
    expect(both("Rain on Saturday.", "Rain on Saturday.")).toBe(1);
    expect(both("The march is on Saturday.", "Bring a coat.")).toBe(1);
  });

  it("waits for WhatsApp while it reviews either variant's words, and holds and sends nothing of them", () => {
    const pending = exampleVariant(9, "Rain", { body: words("Rain on Saturday."), status: "pending" });
    const own = choice(written("Rain on Saturday."), {}, { ...stored, variant: pending });
    expect(own).toMatchObject({ reviewing: pending, held: false, toSubmit: 0 });

    const textVersion = { condition: "going", ...parts("Rain on Saturday.") };
    const draft = { ...stored, textVersion: { ...textVersion, variant: pending } };
    const version = choice(written("The march is on Saturday.", { textVersion }), {}, draft);
    expect(version).toMatchObject({ reviewing: pending, held: false, toSubmit: 0 });
    // Once the conditional variant's taken away, what the draft still has of it is waited for no longer.
    expect(choice(written("Bring a coat."), {}, draft).reviewing).toBeUndefined();
  });
});

describe("the steps", () => {
  const was = { side: "except", editing: true, newTab: true, ownKey: 4 } as const;

  it("changes one variant's parts, the conditional one's saved whole, with the template's name", () => {
    const text = { ...onGoing, title: "Going" };
    expect(changeParts(text, approved, "except", { header: "image" }).changes).toEqual({
      title: "Going",
      header: "image",
    });
    expect(changeParts(text, approved, "only", { header: "image" }).changes).toEqual({
      title: "Going",
      textVersion: { ...text.textVersion, header: "image" },
    });
    expect(partsOf(text, "except").body).toEqual(text.body);
    expect(partsOf(text, "only")).toEqual(text.textVersion);
  });

  it("is edited as new only while a variant's words are still an approved one's", () => {
    const rain = { body: words("Rain on Saturday.") };
    expect(changeParts(onGoing, approved, "except", rain).writing(was)).toEqual(was);
    const alone = written("The march is on Saturday.");
    expect(changeParts(alone, approved, "except", rain).writing(was)).toEqual({ ...was, editing: false });
  });

  it("adds a conditional variant as a copy of the default one, and opens it", () => {
    const text = written("Rain on Saturday.", { title: "Rain", header: "location", place: examplePlace });
    const step = addVariant(text, approved, "going");
    const { body, header, place, pictureId, buttons } = text;
    expect(step.changes).toEqual({
      title: "Rain",
      textVersion: { condition: "going", body, header, place, pictureId, buttons },
    });
    expect(step.writing(was).side).toBe("only");
  });

  it("takes a variant away, the other then for everyone, its words in a new editor if they moved", () => {
    const only = removeVariant(onGoing, approved, "only");
    expect(only.changes).toEqual({ title: "", textVersion: null });
    expect(only.writing(was).ownKey).toBe(4);
    const except = removeVariant(onGoing, approved, "except");
    expect(except.changes).toEqual({ title: "", ...parts("See you on Saturday."), textVersion: null });
    expect(except.writing(was).ownKey).toBe(5);
  });

  it("starts and discards a new template, empty, in a new editor", () => {
    expect(startNew().changes).toEqual(nothing);
    expect(startNew().writing(was)).toEqual({ side: "except", editing: false, newTab: true, ownKey: 5 });
    expect(discard().changes).toEqual(nothing);
    expect(discard().writing(was)).toEqual({ side: "except", editing: false, newTab: false, ownKey: 5 });
  });

  it("chooses a template whole, keeping what its headers show, and opens its conditional variant if it has one", () => {
    const one = chooseTemplate(march, onGoing);
    expect(one.changes).toEqual({
      templateId: 1,
      title: "March",
      body: march.default.body,
      header: null,
      buttons: [],
      textVersion: null,
    });
    expect(one.writing(was)).toEqual({ side: "except", editing: false, newTab: false, ownKey: 4 });

    const placed = { ...onGoing, textVersion: { ...onGoing.textVersion!, place: examplePlace, pictureId: "a" } };
    const two = chooseTemplate(going, placed);
    expect(two.changes.textVersion).toEqual({
      condition: "going",
      body: going.conditional.body,
      header: null,
      buttons: [],
      place: examplePlace,
      pictureId: "a",
    });
    expect(two.writing(was).side).toBe("only");
    expect(chooseTemplate(going, nothing).changes.textVersion).toMatchObject({ place: null, pictureId: null });
  });

  it("lets a template go, keeping what its header showed", () => {
    expect(letGo().changes).toEqual({
      title: "",
      body: EMPTY_MAILING_DOC,
      header: null,
      buttons: [],
      textVersion: null,
    });
    expect(letGo().writing(was)).toEqual({ ...was, newTab: false });
  });

  it("edits a template as new under a copy's name, numbered after the copies there are", () => {
    const first = editAsNew(march, templates);
    expect(first.changes.title).not.toBe("March");
    expect(first.writing(FIRST_WRITING).editing).toBe(true);
    const copy = { ...march, id: 5, name: first.changes.title! };
    expect(editAsNew(march, [...templates, copy]).changes.title).not.toBe(copy.name);
  });
});
