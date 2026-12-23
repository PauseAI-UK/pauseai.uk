"use client";

import { useMemo, useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { broadcastStart } from "@/lib/broadcasts/broadcasts";
import type { NotTaken, TemplateRefusal } from "@/lib/broadcasts/drafts.server";
import type { LinkCard } from "@/lib/broadcasts/link-card";
import { lastDay, type AfterWhat } from "@/lib/broadcasts/rolling";
import type { WrittenText } from "@/lib/broadcasts/template-choice";
import type { WrittenBroadcast } from "@/lib/broadcasts/written.server";
import type { FormResult } from "@/lib/form-result";
import { checkMailingDoc, EMPTY_MAILING_DOC, isBlankMailing } from "@/lib/mailings/doc";
import { isChat, type Provider } from "@/lib/providers";
import { useDraftWriter, type DraftActions, type SaveRefusal } from "../mailings/DraftWriter";
import { type TemplateActions, type UnlessStale } from "./useTemplateWriter";

/** What a broadcast's page can change: a text's template, whose words are an email's too (`body`), and the rest. */
export type Changes = WrittenText & {
  subject: string;
  /** What sends an email (providersOn("email")). */
  provider: Provider;
  dueAt: Date | null;
  /** When it stops trying, in minutes after its time; null for the most (sendingStopsAt). */
  finishMinutes: number | null;
  /**
   * Whether it keeps adding people (lib/broadcasts/rolling.ts): its days after, what they count from, and its last
   * day, yyyy-mm-dd, which the save keeps as that day's end; all null for one that goes once. Each change says all three.
   */
  afterDays: number | null;
  afterWhat: AfterWhat | null;
  endsOn: string | null;
};

/**
 * The broadcast pages' Server Actions (app/(staff)/staff/_components/broadcasts/actions.ts), which the page hands
 * in. Each answers a result (lib/form-result.ts) or redirects; refused as "gone", the draft was deleted, or is no
 * longer one, since the page loaded.
 */
export type BroadcastWriterActions = DraftActions &
  TemplateActions & {
    /** Sends `to` a test copy, filled in for a made-up recipient meeting `meets` (fakeRecipient); says where it went. */
    sendTest: (id: number, meets: string[], to: string) => Promise<FormResult<"gone" | "not-sent", { to: string }>>;
    /** Schedules it; not scheduled as WhatsApp didn't take the new words scheduling sends it, says what WhatsApp said. */
    schedule: (
      id: number,
      version: number,
    ) => Promise<FormResult<SaveRefusal | TemplateRefusal | "not-taken", object, NotTaken>>;
    /** Deletes the draft, and goes to the list of broadcasts. */
    deleteDraft: (form: FormData) => Promise<FormResult<never>>;
    /** Changes the Consent a draft goes under; says the draft's version it made. */
    changeConsent: (id: number, consent: string) => Promise<FormResult<"gone" | "conflict", { version: number }>>;
    /** Makes a draft under a Consent, from New broadcast, and opens it. */
    create: (consent: string) => Promise<FormResult<never>>;
    /** The card WhatsApp would show at the top of a text for its link to `url`, if any. */
    linkCard: (url: string) => Promise<FormResult<never, { card: LinkCard | null }>>;
  };

/**
 * A draft broadcast being written: what its page can change, saved as it's
 * typed (useDraftWriter). An email with nothing written yet starts with a
 * greeting and a signature (`start`), saved with its first change.
 */
export function useBroadcastDraft(draft: WrittenBroadcast, actions: BroadcastWriterActions) {
  const organisation = useOrganisation();
  const start = broadcastStart(organisation.name);
  const [fresh] = useState<Partial<Changes>>(() =>
    !isChat(draft.channel) && !draft.subject && isBlankMailing(draft.body) ? { body: start } : {},
  );
  const writer = useDraftWriter<Changes>({
    id: draft.id,
    version: draft.version,
    initial: {
      subject: draft.subject,
      body: draft.body,
      provider: draft.provider,
      dueAt: draft.dueAt,
      finishMinutes: draft.finishMinutes,
      afterDays: draft.afterDays,
      afterWhat: draft.afterWhat,
      endsOn: draft.endsAt && lastDay(draft.endsAt, organisation),
      title: draft.title,
      header: draft.header,
      place: draft.place,
      pictureId: draft.pictureId,
      buttons: draft.buttons,
      textVersion: draft.textVersion && {
        condition: draft.textVersion.condition,
        body: draft.textVersion.body,
        header: draft.textVersion.header,
        place: draft.textVersion.place,
        pictureId: draft.textVersion.pictureId,
        buttons: draft.textVersion.buttons,
      },
    },
    fresh,
    attachments: draft.attachments,
    actions,
  });
  const body = useMemo(() => checkMailingDoc(writer.values.body) ?? EMPTY_MAILING_DOC, [writer.values.body]);
  const unlessStale: UnlessStale = (answer) =>
    answer.catch((error: unknown) => {
      if (writer.stale(error)) return undefined;
      throw error;
    });
  return { ...writer, start, body, unlessStale };
}

/** What useBroadcastDraft gives: a draft, and how it's changed and saved. */
export type BroadcastDraft = ReturnType<typeof useBroadcastDraft>;
