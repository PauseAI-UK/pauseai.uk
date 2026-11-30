import { INVITED, isAnswer, NEVER_ASKED, REPLIED, type RecordedStatus } from "@/lib/asks/asks";
import {
  checkInline,
  checkMarks,
  isObject,
  paragraph,
  type Block,
  type Inline,
  type LetterDoc,
  type Mark,
} from "@/lib/letters/format";

// A mailing's letter: a letter's formatting (lib/letters/format.ts), with
// merge fields, filled in with each recipient's values, and parts only
// some recipients get, those who meet the part's condition. The editor
// (MailingEditor) sends it as JSON; the server checks it here, and writes
// each recipient's letter from it, as a plain letter, so the HTML and
// text come from lib/letters/format.ts alone.

/** A merge field: an ID, such as "salutation", which each recipient has a value for. */
export type FieldNode = { type: "field"; attrs: { field: string }; marks?: Mark[] };
export type MailingInline = Inline | FieldNode;
export type MailingParagraph = { type: "paragraph"; content?: MailingInline[] };
export type MailingListItem = { type: "listItem"; content: MailingBlock[] };
export type MailingBulletList = { type: "bulletList"; content: MailingListItem[] };
export type MailingBlockquote = { type: "blockquote"; content: MailingBlock[] };
export type MailingBlock = MailingParagraph | MailingBulletList | MailingBlockquote;
/**
 * A part only those who meet `condition` get, or with NOT_CONDITION before
 * it, only those who don't. Only at the top level: a part isn't in a part.
 */
export type OnlyForNode = { type: "onlyFor"; attrs: { condition: string }; content: MailingBlock[] };
export type MailingDoc = { type: "doc"; content: (MailingBlock | OnlyForNode)[] };

/** An empty letter, to start from. */
export const EMPTY_MAILING_DOC: MailingDoc = { type: "doc", content: [{ type: "paragraph" }] };

/** The mark before a condition for a part only those who don't meet it get. */
export const NOT_CONDITION = "!";

/** A part's condition without NOT_CONDITION, if it has it: what a reader meets or doesn't. */
export function plainCondition(condition: string): string {
  return condition.startsWith(NOT_CONDITION) ? condition.slice(NOT_CONDITION.length) : condition;
}

/**
 * A condition that someone stands on an ask as `level` says, one of the
 * levels the politicians list's Ask filter sets in under one another: an
 * answer, REPLIED, INVITED, ASKED or NEVER_ASKED. "<ask>:<level>".
 */
export function answerCondition(ask: string, level: string): string {
  return `${ask}:${level}`;
}

/** In a condition, everyone asked, answered or not: what the Ask filter has as its blank. */
export const ASKED = "asked";

/**
 * The conditions someone meets by where they stand on each of `asks`, by
 * slug (Standings): an answer, with any reply (REPLIED) and everyone asked
 * (ASKED), as the filter sets the answers under them; asked with no answer
 * yet (INVITED), with everyone asked; or never asked (NEVER_ASKED).
 */
export function standingConditions(asks: string[], standings: Partial<Record<string, RecordedStatus>>): string[] {
  return asks.flatMap((ask) => {
    const status = standings[ask];
    const levels = !status ? [NEVER_ASKED] : isAnswer(status) ? [status, REPLIED, ASKED] : [INVITED, ASKED];
    return levels.map((level) => answerCondition(ask, level));
  });
}

/** Whether a recipient gets a part for `condition`: they meet it, or for one marked NOT_CONDITION, don't. */
function meetsCondition(recipient: MailingRecipientValues, condition: string): boolean {
  return condition.startsWith(NOT_CONDITION)
    ? !recipient.meets.includes(plainCondition(condition))
    : recipient.meets.includes(condition);
}

/**
 * A new letter: `greeting`, then the first of `fields` that's offered, then a
 * comma, as "Dear <salutation>,"; then a line to write on; and with
 * `signature`, a few lines down, its lines.
 */
export function greetingLetter(greeting: string, field: string | undefined, signature: string[] = []): MailingDoc {
  const opening: MailingInline[] = field
    ? [
        { type: "text", text: `${greeting} ` },
        { type: "field", attrs: { field } },
        { type: "text", text: "," },
      ]
    : [{ type: "text", text: `${greeting},` }];
  const signed: MailingBlock[] =
    signature.length > 0
      ? [
          { type: "paragraph" },
          { type: "paragraph" },
          ...signature.map((line) => ({
            type: "paragraph" as const,
            content: [{ type: "text" as const, text: line }],
          })),
        ]
      : [];
  return { type: "doc", content: [{ type: "paragraph", content: opening }, { type: "paragraph" }, ...signed] };
}

/** What a recipient's letter is filled in with: their value for each field, and the conditions they meet. */
export type MailingRecipientValues = { values: Record<string, string>; meets: string[] };

const nonEmptyString = (value: unknown): value is string => typeof value === "string" && value !== "";

function checkMailingInline(node: unknown): MailingInline | undefined {
  if (!isObject(node) || node.type !== "field") return checkInline(node);
  if (!isObject(node.attrs) || !nonEmptyString(node.attrs.field)) return undefined;
  const kept = checkMarks(node.marks);
  if (!kept) return undefined;
  const field = { type: "field" as const, attrs: { field: node.attrs.field } };
  return kept.length > 0 ? { ...field, marks: kept } : field;
}

function checkMailingBlock(node: unknown, depth: number): MailingBlock | undefined {
  if (!isObject(node)) return undefined;
  const content = node.content === undefined ? [] : node.content;
  if (!Array.isArray(content)) return undefined;
  if (node.type === "paragraph") {
    const inline = content.map(checkMailingInline);
    return inline.every(Boolean) ? (paragraph(inline as Inline[]) as MailingParagraph) : undefined;
  }
  if (node.type === "bulletList" && depth < 5) {
    const items = content.map((item): MailingListItem | undefined => {
      if (!isObject(item) || item.type !== "listItem" || !Array.isArray(item.content)) return undefined;
      const blocks = item.content.map((block) => checkMailingBlock(block, depth + 1));
      return blocks.every(Boolean) ? { type: "listItem", content: blocks as MailingBlock[] } : undefined;
    });
    return items.every(Boolean) && items.length > 0
      ? { type: "bulletList", content: items as MailingListItem[] }
      : undefined;
  }
  if (node.type === "blockquote" && depth < 5) {
    const blocks = content.map((block) => checkMailingBlock(block, depth + 1));
    return blocks.every(Boolean) && blocks.length > 0
      ? { type: "blockquote", content: blocks as MailingBlock[] }
      : undefined;
  }
  return undefined;
}

function checkTopBlock(node: unknown): MailingBlock | OnlyForNode | undefined {
  if (!isObject(node) || node.type !== "onlyFor") return checkMailingBlock(node, 0);
  if (!isObject(node.attrs) || !nonEmptyString(node.attrs.condition)) return undefined;
  if (!Array.isArray(node.content) || node.content.length === 0) return undefined;
  const blocks = node.content.map((block) => checkMailingBlock(block, 0));
  return blocks.every(Boolean)
    ? { type: "onlyFor", attrs: { condition: node.attrs.condition }, content: blocks as MailingBlock[] }
    : undefined;
}

/** The editor's document, if it holds only what a mailing's letter may: otherwise undefined. */
export function checkMailingDoc(value: unknown): MailingDoc | undefined {
  if (!isObject(value) || value.type !== "doc" || !Array.isArray(value.content)) return undefined;
  const blocks = value.content.map(checkTopBlock);
  return blocks.every(Boolean) ? { type: "doc", content: blocks as MailingDoc["content"] } : undefined;
}

export function inlinesOf(block: MailingBlock | OnlyForNode): MailingInline[] {
  if (block.type === "paragraph") return block.content ?? [];
  if (block.type === "onlyFor" || block.type === "blockquote") return block.content.flatMap(inlinesOf);
  return block.content.flatMap((item) => item.content.flatMap(inlinesOf));
}

/** The merge fields the letter uses, each once, in the order they first come. */
export function fieldsIn(doc: MailingDoc): string[] {
  const fields = doc.content.flatMap(inlinesOf).flatMap((node) => (node.type === "field" ? [node.attrs.field] : []));
  return [...new Set(fields)];
}

/** The conditions of the letter's parts, each once, in order. */
export function conditionsIn(doc: MailingDoc): string[] {
  const conditions = doc.content.flatMap((block) => (block.type === "onlyFor" ? [block.attrs.condition] : []));
  return [...new Set(conditions)];
}

/**
 * A field filled in: its value, with the field's marks. A value that's a web
 * address, as a broadcast's link to write to their MP is, links to itself,
 * unless the field is in a link of its own.
 */
function fillInline(node: MailingInline, values: Record<string, string>): Inline {
  if (node.type !== "field") return node;
  const text = values[node.attrs.field] ?? "";
  const linked = /^https:\/\/\S+$/.test(text) && !node.marks?.some((mark) => mark.type === "link");
  const marks: Mark[] = [...(node.marks ?? []), ...(linked ? [{ type: "link" as const, attrs: { href: text } }] : [])];
  return marks.length ? { type: "text", text, marks } : { type: "text", text };
}

function fillBlock(block: MailingBlock, values: Record<string, string>): Block {
  if (block.type === "paragraph") {
    // A field with no value leaves no empty text node, which a letter can't have.
    const content = (block.content ?? []).map((node) => fillInline(node, values));
    return paragraph(content.filter((node) => node.type !== "text" || node.text !== ""));
  }
  if (block.type === "blockquote") {
    return { type: "blockquote", content: block.content.map((inner) => fillBlock(inner, values)) };
  }
  return {
    type: "bulletList",
    content: block.content.map((item) => ({
      type: "listItem",
      content: item.content.map((inner) => fillBlock(inner, values)),
    })),
  };
}

/** One recipient's letter: their values in its fields, and only the parts for those who meet what they do. */
export function letterFor(doc: MailingDoc, recipient: MailingRecipientValues): LetterDoc {
  const content = doc.content.flatMap((block) => {
    if (block.type !== "onlyFor") return [fillBlock(block, recipient.values)];
    if (!meetsCondition(recipient, block.attrs.condition)) return [];
    return block.content.map((inner) => fillBlock(inner, recipient.values));
  });
  return { type: "doc", content };
}

/** Whether the letter has no words or fields in it. */
export function isBlankMailing(doc: MailingDoc): boolean {
  return doc.content
    .flatMap(inlinesOf)
    .every((node) => node.type === "hardBreak" || (node.type === "text" && !node.text.trim()));
}

/** The fields a new letter's greeting can use, the first every recipient has. */
export const GREETING_FIELDS = ["salutation", "name"];

/**
 * Whether a letter has nothing written in it yet: blank, or only a greeting,
 * by `greeting`, with any of GREETING_FIELDS or none, as a new draft starts.
 */
export function isUnwritten(doc: MailingDoc, greeting: string): boolean {
  const letter = JSON.stringify(doc);
  return (
    isBlankMailing(doc) ||
    [...GREETING_FIELDS, undefined].some((field) => letter === JSON.stringify(greetingLetter(greeting, field)))
  );
}
