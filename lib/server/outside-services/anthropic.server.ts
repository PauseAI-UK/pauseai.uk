import "server-only";
import { z } from "zod";
import { anthropicFake } from "@/lib/server/fixtures/fakes/anthropic";
import { config } from "@/lib/server/config.server";
import { OutsideFailure, outsideJson, type Shape } from "./outside-failure.server";
import { OutsideBinding } from "./outside-binding.server";

class Anthropic extends OutsideBinding {
  readonly service = "anthropic";
  readonly hosts = ["api.anthropic.com"];
  readonly fake = anthropicFake;
  readonly keyFrom = { setting: "ANTHROPIC_API_KEY", read: () => config.anthropicApiKey };
}

const anthropic = new Anthropic();

// Anthropic's Messages API, for Claude's judgement of the press survey's
// finds (lib/press/review.ts): one request, answered as JSON to a schema
// (structured outputs, `output_config.format`). It's asked here with fetch, through outsideFetch, as every outside
// service is, so a fixture build answers with its fake.

/**
 * Claude Haiku 5.5, the cheapest: the survey reads text, not photos, and
 * staff check every find, so the cheapest model is enough. Low effort, as
 * it sorts rather than reasons at length.
 */
export const CLAUDE_MODEL = "claude-haiku-5-5";

/**
 * For what's asked once and kept, where a steadier answer is worth more:
 * a news site's tier, which Haiku gave differently from one asking to the
 * next more often than Sonnet did.
 */
export const CAREFUL_MODEL = "claude-sonnet-5-5";

/** The API version every request names, in its anthropic-version header. */
const API_VERSION = "2026-10-21";

/** Enough for a verdict on each of a night's finds, with Claude's thinking, which counts towards it. */
const MAX_TOKENS = 16_000;

/** A message of Claude's, as far as we read it (https://platform.claude.com/docs/en/api/messages/create). */
const MESSAGE = z.object({
  stop_reason: z.string().nullable(),
  content: z.array(
    z.object({
      type: z.string(),
      /** None for a block that isn't text, such as Claude's thinking. */
      text: z.string().optional(),
    }),
  ),
});

/** `shape` as the JSON schema Claude is asked to answer to, without the draft of JSON Schema it's in. */
export function schemaOf(shape: Shape<unknown>): object {
  const { $schema: _draft, ...schema } = z.toJSONSchema(shape);
  return schema;
}

/** What Claude answers `prompt` with, under `system`, as JSON of `shape`, which it's asked for; asked of `model`, else Haiku. */
export async function askClaude<T>({
  system,
  prompt,
  shape,
  model = CLAUDE_MODEL,
}: {
  system: string;
  prompt: string;
  shape: Shape<T>;
  model?: string;
}): Promise<T> {
  const res = await anthropic.ask("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": await anthropic.key(),
      "anthropic-version": API_VERSION,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: MAX_TOKENS,
      system,
      messages: [{ role: "user", content: prompt }],
      output_config: { effort: "low", format: { type: "json_schema", schema: schemaOf(shape) } },
    }),
    cache: "no-store",
    // Asking again asks again, and changes nothing.
    repeat: "reads",
  });
  const message = await anthropic.json(res, MESSAGE, "/v1/messages");
  // A refusal, or an answer cut short, isn't the JSON asked for.
  if (message.stop_reason !== "end_turn") {
    throw new OutsideFailure("anthropic", "refused", { message: `Claude stopped: ${message.stop_reason}` });
  }
  const text = message.content.find((block) => block.type === "text")?.text ?? "";
  return outsideJson("anthropic", shape, text);
}
