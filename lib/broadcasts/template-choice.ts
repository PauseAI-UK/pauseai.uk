import { EMPTY_MAILING_DOC, isBlankMailing } from "@/lib/mailings/doc";
import { broadcastsCopy } from "./copy";
import { sameTemplate } from "./broadcasts";
import type { TextTemplateParts, TextVersion } from "./text-parts";
import { versionStanding, type VersionStanding } from "./version-standing";
import type { WhatsAppTemplate, WhatsAppVariant, WrittenBroadcast } from "./written.server";

// Choosing or writing a WhatsApp broadcast's template, as rules: how what's
// written stands (templateChoice), and each thing staff do to it as a step
// (TemplateStep), which says what it changes in the draft and in the writer.
// The writer keeps no note of which template its words are; the words say.

/** Which of a text's two variants: for those who meet its condition, or everyone else. */
export type VersionSide = "only" | "except";

/** One variant's words, header kind and buttons, and the place or picture its header shows. */
export type VariantParts = Omit<TextVersion, "condition">;

/** What's written of a WhatsApp broadcast: its template's name, its default variant, and its conditional one, if any. */
export type WrittenText = VariantParts & {
  title: string;
  textVersion: TextVersion | null;
  /**
   * An approved template chosen in the dropdown, said to the save once, as it's chosen. The page keeps what's
   * written, not which template it is, so this only tells two templates with the same words apart.
   */
  templateId?: number;
};

/** Where the writer is with a template, which the draft doesn't keep. */
export type Writing = {
  /** Which variant is open, once there are two. */
  side: VersionSide;
  /** Whether an approved template's words are being edited as a new one: every variant is free to change, though its words are still an approved variant's. */
  editing: boolean;
  /** Whether New template was chosen in the dropdown, perhaps with nothing written yet. */
  newTab: boolean;
  /** Counts the times the default variant's words were replaced, as an editor reads its words once, so is made anew for each. */
  ownKey: number;
};

/** Where a writer starts. */
export const FIRST_WRITING: Writing = { side: "only", editing: false, newTab: false, ownKey: 0 };

/** What one thing staff do changes: in the draft, to be saved, and in the writer. */
export type TemplateStep = { changes: Partial<WrittenText>; writing: (now: Writing) => Writing };

/** How a text's words stand: a template chosen, new words, or none yet. */
export type TextWords = "chosen" | "new" | "none";

/** How what's written stands. */
export type TemplateChoice = {
  /** The variants WhatsApp has approved, each once, as templates share them. */
  approved: WhatsAppVariant[];
  /** The approved template what's written is, whole, which the dropdown shows as chosen; none while one is edited as new. */
  template: WhatsAppTemplate | undefined;
  /** How each variant stands with WhatsApp: the default one is `except`, and `only` the conditional one. */
  stands: Record<VersionSide, VersionStanding<WhatsAppVariant>>;
  /** Words WhatsApp is reviewing, either variant's, which taking back takes back together. */
  reviewing: WhatsAppVariant | undefined;
  /** Whether it's a new template: New template chosen, or words that aren't an approved one's. */
  writingNew: boolean;
  /** Whether it's a new one with anything written, which choosing another would lose. Not while WhatsApp reviews it. */
  held: boolean;
  words: TextWords;
  /** How many variants go to WhatsApp for approval: one for each with new words, but one for both when they'd be the same (submitTemplate). */
  toSubmit: number;
};

/** The approved variants of `templates`, each once. */
function variantsOf(templates: WhatsAppTemplate[]): WhatsAppVariant[] {
  const all = templates.flatMap((one) => [one.default, ...(one.conditional ? [one.conditional] : [])]);
  return [...new Map(all.map((variant) => [variant.id, variant])).values()];
}

/** Whether what's written is `template`, whole: both its variants, and who the conditional one is for. */
function isTemplate(written: WrittenText, template: WhatsAppTemplate): boolean {
  if (!sameTemplate(written, template.default)) return false;
  const { textVersion } = written;
  if (!textVersion || !template.conditional) return !textVersion && !template.conditional;
  return template.condition === textVersion.condition && sameTemplate(textVersion, template.conditional);
}

/**
 * How what's written stands, among the approved `templates`. `stored` is the
 * draft as the page last heard, for the template and variants it has. Where
 * more than one template has the same words, it's the one chosen here, or
 * else the draft's own.
 */
export function templateChoice(
  written: WrittenText,
  stored: Pick<WrittenBroadcast, "template" | "variant" | "textVersion">,
  templates: WhatsAppTemplate[],
  { editing, newTab }: Writing,
): TemplateChoice {
  const { textVersion } = written;
  const approved = variantsOf(templates);
  const whole = editing ? [] : templates.filter((one) => isTemplate(written, one));
  const template =
    whole.find((one) => one.id === written.templateId) ??
    whole.find((one) => one.id === stored.template?.id) ??
    whole[0];
  // Only a whole approved template has its words fixed: on a new one, words an approved variant has are free to
  // change, and go for approval only once they do.
  const stands = {
    except: versionStanding(written, stored.variant, approved, !template),
    only: versionStanding(textVersion ?? written, stored.textVersion?.variant, approved, !template),
  };
  const { waiting } = stands.except;
  const reviewing = waiting ?? (textVersion ? stands.only.waiting : undefined);
  const blank = isBlankMailing(written.body);
  const writingNew = !template && (newTab || !blank || Boolean(textVersion));
  const anything = Boolean(
    written.title.trim() || !blank || written.header || written.buttons.length > 0 || textVersion,
  );
  const ownNew = writingNew && !stands.except.approved && !waiting;
  const versionNew =
    textVersion !== null && !stands.only.approved && !stands.only.waiting && !sameTemplate(textVersion, written);
  return {
    approved,
    template,
    stands,
    reviewing,
    writingNew,
    held: writingNew && !reviewing && anything,
    words: stands.except.approved ? "chosen" : writingNew ? "new" : "none",
    toSubmit: Number(ownNew) + Number(versionNew),
  };
}

/** A template with nothing in it: no name, words, header, buttons or conditional variant. */
const NOTHING_WRITTEN = {
  title: "",
  body: EMPTY_MAILING_DOC,
  header: null,
  place: null,
  pictureId: null,
  buttons: [],
  textVersion: null,
} satisfies Partial<WrittenText>;

/** One variant's parts, as written. */
export function partsOf(written: WrittenText, side: VersionSide): VariantParts {
  return side === "only" ? written.textVersion! : written;
}

/**
 * A change to what's written. It says the template's name too, as the save
 * names the template by it. Once no variant's words are an approved one's,
 * they're new by themselves, so they're no longer being edited as new.
 */
function write(written: WrittenText, approved: TextTemplateParts[], changes: Partial<WrittenText>): TemplateStep {
  const next = { ...written, ...changes };
  const still = [next, ...(next.textVersion ? [next.textVersion] : [])].some((parts) =>
    approved.some((one) => sameTemplate(parts, one)),
  );
  return {
    changes: { title: written.title, ...changes },
    writing: (now) => (still ? now : { ...now, editing: false }),
  };
}

/** Changes one variant's parts. The conditional one's are saved whole. */
export function changeParts(
  written: WrittenText,
  approved: TextTemplateParts[],
  side: VersionSide,
  parts: Partial<VariantParts>,
): TemplateStep {
  const changes = side === "only" ? { textVersion: { ...written.textVersion!, ...parts } } : parts;
  return write(written, approved, changes);
}

/** Adds a conditional variant for those who meet `condition`, a copy of the default one, and opens it. */
export function addVariant(written: WrittenText, approved: TextTemplateParts[], condition: string): TemplateStep {
  const { body, header, place, pictureId, buttons } = written;
  const step = write(written, approved, { textVersion: { condition, body, header, place, pictureId, buttons } });
  return { ...step, writing: (now) => ({ ...step.writing(now), side: "only" }) };
}

/** Takes one variant away: the other is then the broadcast for everyone. */
export function removeVariant(written: WrittenText, approved: TextTemplateParts[], side: VersionSide): TemplateStep {
  if (side === "only") return write(written, approved, { textVersion: null });
  const { body, header, place, pictureId, buttons } = written.textVersion!;
  const step = write(written, approved, { body, header, place, pictureId, buttons, textVersion: null });
  return {
    ...step,
    writing: (now) => {
      const next = step.writing(now);
      return { ...next, ownKey: next.ownKey + 1 };
    },
  };
}

/** Starts a new template, with nothing in it. */
export function startNew(): TemplateStep {
  return {
    changes: NOTHING_WRITTEN,
    writing: (now) => ({ ...now, editing: false, newTab: true, ownKey: now.ownKey + 1 }),
  };
}

/** Discards a new template being written: everything of it gone, and the dropdown free to choose again. */
export function discard(): TemplateStep {
  return {
    changes: NOTHING_WRITTEN,
    writing: (now) => ({ ...now, editing: false, newTab: false, ownKey: now.ownKey + 1 }),
  };
}

/**
 * Chooses an approved template, whole: its variants, and who the conditional
 * one is for, which opens. What each header shows is the broadcast's own, so
 * it stays.
 */
export function chooseTemplate(template: WhatsAppTemplate, written: WrittenText): TemplateStep {
  const { conditional } = template;
  const partsIn = ({ body, header, buttons }: WhatsAppVariant) => ({ body, header, buttons });
  return {
    changes: {
      templateId: template.id,
      title: template.name,
      ...partsIn(template.default),
      textVersion: conditional && {
        condition: template.condition!,
        ...partsIn(conditional),
        place: written.textVersion?.place ?? null,
        pictureId: written.textVersion?.pictureId ?? null,
      },
    },
    writing: (now) => ({ ...now, editing: false, newTab: false, side: conditional ? "only" : now.side }),
  };
}

/** Lets the template chosen go, before it's deleted, so nothing has it. What its header showed stays, for the next. */
export function letGo(): TemplateStep {
  const { title, body, header, buttons, textVersion } = NOTHING_WRITTEN;
  return { changes: { title, body, header, buttons, textVersion }, writing: (now) => ({ ...now, newTab: false }) };
}

/** A copy of template `name`'s name, numbered after any of `names` that copy it already. */
function copyName(name: string, names: string[]): string {
  const { copyName: numbered } = broadcastsCopy.broadcastPages;
  let n = 2;
  while (names.includes(numbered(name, n))) n++;
  return numbered(name, n);
}

/**
 * Edits an approved template as a new one: a copy under a new name, every
 * variant's words free to change. Nothing is new till a variant's words,
 * header kind or buttons change, and then only that variant goes for approval.
 */
export function editAsNew(template: WhatsAppTemplate, templates: WhatsAppTemplate[]): TemplateStep {
  const names = templates.map((one) => one.name);
  return { changes: { title: copyName(template.name, names) }, writing: (now) => ({ ...now, editing: true }) };
}
