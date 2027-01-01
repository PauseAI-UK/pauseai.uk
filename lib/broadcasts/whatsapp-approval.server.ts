import "server-only";
import { fieldsIn } from "@/lib/mailings/doc";
import { publicText } from "@/lib/problems";
import { TEXT_PROVIDERS } from "@/lib/providers";
import { config } from "@/lib/server/config.server";
import { query } from "@/lib/server/db.server";
import { orFallback } from "@/lib/server/outside-services/fallback.server";
import {
  createTemplate,
  deleteTemplate,
  uploadExample,
  WhatsAppRequestError,
} from "@/lib/server/outside-services/whatsapp.server";
import { problem } from "@/lib/server/problems.server";
import { BROADCAST_FIELDS, fakeRecipient, hasField, HAS_MP } from "./broadcasts";
import { broadcastProblems } from "./copy";
import type { TemplateNotTaken } from "./drafts.server";
import { textBackend } from "./providers.server";
import { inOrder, type TextTemplateParts } from "./text-parts";
import { pictureOf } from "./text-pictures.server";
import { templateText } from "./whatsapp-template";
import { templateParams } from "./whatsapp-texts.server";

// A text's words as they go to WhatsApp for approval, and come back from it:
// each variant sent as a template, withdrawn while it waits, and an approved
// one deleted. A broadcast's writer and its drafts (drafts.server.ts) ask
// for each; the calls to Meta are here.

/** A variant going to WhatsApp for approval: its ID here, the name WhatsApp has it by, and what it says. */
export type ForApproval = TextTemplateParts & { id: number; metaName: string; pictureId: string | null };

/**
 * Sends a variant's words to WhatsApp for approval, as a marketing
 * template in British English, each field a named parameter with an
 * example, the footer every one has, saying a reply of stop stops it, and
 * its header and buttons, reply buttons first; a picture header with the
 * broadcast's picture uploaded as its example, through the Meta app
 * (uploadExample), which submitTemplate has checked is set. Keeps
 * WhatsApp's ID for it. Gives null if WhatsApp took them, else why not,
 * reporting it.
 */
export async function sendForApproval(template: ForApproval): Promise<TemplateNotTaken | null> {
  const backend = await textBackend();
  if (!backend) return { failed: null };
  const footer = TEXT_PROVIDERS.whatsapp.stopLine;
  try {
    const picture = template.header === "image" ? (await pictureOf(template.pictureId!))! : undefined;
    const header = picture
      ? {
          kind: "image" as const,
          example: await uploadExample(backend.keys, config.whatsappAppId!, {
            name: `${template.metaName}.${picture.type === "image/png" ? "png" : "jpg"}`,
            type: picture.type,
            content: new Uint8Array(picture.content),
          }),
        }
      : template.header === "location"
        ? { kind: "location" as const }
        : undefined;
    const made = await createTemplate(backend.keys, {
      name: template.metaName,
      body: templateText(template.body),
      examples: templateParams(
        template.body,
        fakeRecipient([...BROADCAST_FIELDS.map(hasField), HAS_MP], "text", fieldsIn(template.body)),
      ),
      footer,
      ...(header && { header }),
      buttons: inOrder(template.buttons).map((button) =>
        button.url === undefined ? { text: button.text.trim() } : { text: button.text.trim(), url: button.url.trim() },
      ),
    });
    // Its footer kept as it went, so every page shows what people got.
    await query("UPDATE whatsapp_template_variants SET meta_id = $2, footer = $3 WHERE id = $1", [
      template.id,
      made.id,
      footer,
    ]);
    return null;
  } catch (error) {
    problem(broadcastProblems.templateNotSent({ template: publicText(template.metaName) }), error);
    return { failed: error instanceof WhatsAppRequestError ? error.reason : null };
  }
}

/**
 * Deletes variants sent for approval from WhatsApp, reporting any it won't
 * delete; not one with no name there, never sent.
 */
export async function withdrawAtWhatsApp(variants: { metaName: string | null }[]): Promise<void> {
  const sent = variants.filter((variant): variant is { metaName: string } => Boolean(variant.metaName));
  const backend = sent.length ? await textBackend() : undefined;
  for (const variant of backend ? sent : []) {
    await orFallback(broadcastProblems.templateNotDeleted({ template: publicText(variant.metaName) }), undefined, () =>
      deleteTemplate(backend!.keys, variant.metaName),
    );
  }
}

/**
 * Deletes approved variants from WhatsApp, each in turn, stopping at one it
 * refuses, which is reported: the IDs of those it deleted; "failed" with no
 * keys, as on a deploy preview, where nothing can reach WhatsApp.
 */
export async function deleteAtWhatsApp(variants: { id: number; name: string }[]): Promise<number[] | "failed"> {
  const backend = await textBackend();
  if (!backend) return "failed";
  const gone: number[] = [];
  for (const variant of variants) {
    const deleted = await orFallback(
      broadcastProblems.approvedNotDeleted({ template: publicText(variant.name) }),
      "failed" as const,
      () => deleteTemplate(backend.keys, variant.name),
    );
    if (deleted === "failed") break;
    gone.push(variant.id);
  }
  return gone;
}
