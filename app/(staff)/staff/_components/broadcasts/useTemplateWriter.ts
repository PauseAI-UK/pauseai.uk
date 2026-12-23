"use client";

import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useSave } from "@/components/ui/useSave";
import type { FormResult } from "@/lib/form-result";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { NotTaken, TemplateDeleteResult, TemplateRefusal } from "@/lib/broadcasts/drafts.server";
import {
  addVariant,
  changeParts,
  chooseTemplate,
  discard,
  editAsNew,
  FIRST_WRITING,
  letGo,
  removeVariant,
  startNew,
  templateChoice,
  type TemplateStep,
  type VariantParts,
  type VersionSide,
  type WrittenText,
} from "@/lib/broadcasts/template-choice";
import { MOST_PICTURE_BYTES, type TextPlace } from "@/lib/broadcasts/text-parts";
import type { WhatsAppTemplate, WrittenBroadcast } from "@/lib/broadcasts/written.server";
import { useTellPage } from "../ui/ResultForm";

const copy = broadcastsCopy.broadcastPages;

/** The Server Actions for a text's template: sending it to WhatsApp, taking it back and deleting it, and what its header shows. */
export type TemplateActions = {
  /** Sends a text's new words to WhatsApp for approval, by the name they're given; says whether it took them. */
  submitTemplate: (id: number) => Promise<FormResult<TemplateRefusal | "not-taken", object, NotTaken>>;
  /** Takes them back, so they can be changed. */
  withdrawTemplate: (id: number) => Promise<FormResult<"gone">>;
  /** Deletes an approved template no broadcast has, from WhatsApp too. */
  deleteTemplate: (templateId: number) => Promise<FormResult<Exclude<TemplateDeleteResult, "deleted">>>;
  /** The places a Google Maps link or words point at, for a text's map. */
  findPlaces: (input: string) => Promise<FormResult<never, { places: TextPlace[] }>>;
  /** Keeps a picture for a text's top, from a form with its file. */
  uploadPicture: (form: FormData) => Promise<FormResult<"not-picture" | "too-big", { pictureId: string }>>;
};

/**
 * What an action answers; nothing from one the site no longer has, which
 * leaves the draft outdated, as the page says over it (useDraftWriter's
 * `stale`).
 */
export type UnlessStale = <Answer>(answer: Promise<Answer>) => Promise<Answer | undefined>;

/**
 * Writing or choosing a WhatsApp broadcast's template: how what's written
 * stands (templateChoice), and each thing staff can do to it, by the steps
 * in lib/broadcasts/template-choice.ts, or by asking WhatsApp. An email has
 * no template, so its page uses none of this.
 */
export function useTemplateWriter({
  draft,
  templates,
  written,
  change,
  saveNow,
  actions,
  unlessStale,
}: {
  draft: WrittenBroadcast;
  /** The approved templates. */
  templates: WhatsAppTemplate[];
  written: WrittenText;
  /** Changes the draft, and saves it, as useDraftWriter's do. */
  change: (changes: Partial<WrittenText>) => void;
  saveNow: () => Promise<boolean>;
  actions: TemplateActions;
  unlessStale: UnlessStale;
}) {
  const router = useRouter();
  const tell = useTellPage();
  const [writing, setWriting] = useState(FIRST_WRITING);
  const choice = templateChoice(written, draft, templates, writing);
  const { approved, reviewing, writingNew } = choice;
  const take = (step: TemplateStep) => {
    change(step.changes);
    setWriting(step.writing);
  };

  // New words WhatsApp has taken for approval: the button stays pending till the page is back with them waiting.
  const [submitted, setSubmitted] = useState(false);
  // Why the words didn't go for approval just now, so they're still here to send again: an alert under the button.
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submit, submitting, submitBroke] = useSave(
    async () => {
      if (!(await saveNow())) return undefined;
      return unlessStale(actions.submitTemplate(draft.id));
    },
    {
      done: (result) => {
        // An outdated page says so over the draft, not here.
        if (!result) return;
        if (!result.ok)
          return setSubmitError(
            result.reason === "not-taken" ? copy.submitFailed(result.said) : copy.submitRefused[result.reason],
          );
        // It stays on the draft, brought back as sent, its top in view, where a strip says it's waiting for WhatsApp.
        setSubmitted(true);
        router.refresh();
        window.scrollTo({ top: 0, behavior: "instant" });
      },
    },
  );

  // Once taken back, the words can be changed again: Write is brought fully into view once the page has them.
  const withdrew = useRef(false);
  const writeCard = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!withdrew.current) return;
    withdrew.current = false;
    writeCard.current!.scrollIntoView({ block: "start", behavior: "instant" });
  }, [reviewing]);
  const withdraw = async () => {
    const result = await unlessStale(actions.withdrawTemplate(draft.id));
    // An outdated page says so over the draft, not here.
    if (!result) return;
    // They wait for WhatsApp no longer, so Send for approval, once it's back, waits for nothing.
    setSubmitted(false);
    // With none waiting to take back, the page is back as the template stands, and its top says so.
    if (!result.ok) return tell(copy.refusals.withdraw.gone);
    withdrew.current = true;
    router.refresh();
  };

  // Why the template chosen wasn't deleted just now: an alert under it.
  const [deleteError, setDeleteError] = useState<string | null>(null);
  // This draft lets the template go first, so nothing has it, and chooses again after. Letting it go takes its line
  // away, and its button with it, so why it wasn't deleted is said under the dropdown.
  const deleteChosen = async (one: WhatsAppTemplate): Promise<FormResult<never>> => {
    setDeleteError(null);
    take(letGo());
    // While the draft won't save, it may have the template still, so it isn't deleted; the draft says why.
    if (!(await saveNow())) return { ok: true };
    try {
      // An outdated page says so over the draft, not here.
      const result = await unlessStale(actions.deleteTemplate(one.id));
      if (result && !result.ok) setDeleteError(copy.deleteRefused[result.reason]);
    } catch (error) {
      // Thrown on, for the button's form to tell the site of it (useFormResult).
      setDeleteError(copy.deleteRefused.failed);
      throw error;
    } finally {
      router.refresh();
    }
    return { ok: true };
  };

  // The places a link or words point at, for a text's map: none on a page gone out of date, which says so over the draft.
  const findPlaces = async (input: string) => (await unlessStale(actions.findPlaces(input)))?.places ?? [];
  // A picture kept for a text's top: its ID, or why it can't be one; nothing on a page gone out of date. One too big
  // isn't sent, as more than a form can send never reaches the site to be refused.
  const uploadPicture = async (file: File) => {
    if (file.size > MOST_PICTURE_BYTES) return { refused: "too-big" as const };
    const form = new FormData();
    form.set("file", file);
    const kept = await unlessStale(actions.uploadPicture(form));
    return kept && (kept.ok ? { pictureId: kept.pictureId } : { refused: kept.reason });
  };

  // The preview's toggle switches the variants' tabs above it too, changing how tall Write is: the Preview card, which
  // the toggle is in, is kept where it was on the screen, so the page doesn't jump under the pointer.
  const { side } = writing;
  const previewCard = useRef<HTMLElement | null>(null);
  const kept = useRef<{ element: Element; top: number } | null>(null);
  useLayoutEffect(() => {
    const place = kept.current;
    if (!place) return;
    kept.current = null;
    // Now, and each time the page's height changes for two seconds after, as the open tab's editor fills in once
    // it's drawn, however slowly. Instantly, as the site's pages scroll smoothly, which would make each a slow slide.
    const hold = () =>
      window.scrollBy({ top: place.element.getBoundingClientRect().top - place.top, behavior: "instant" });
    hold();
    const resized = new ResizeObserver(hold);
    resized.observe(document.body);
    const done = setTimeout(() => resized.disconnect(), 2000);
    return () => {
      resized.disconnect();
      clearTimeout(done);
    };
  }, [side]);
  const open = (next: VersionSide) => setWriting((now) => ({ ...now, side: next }));

  return {
    ...choice,
    written,
    side,
    ownKey: writing.ownKey,
    /** Opens a variant's tab. */
    open,
    /** The same, from the preview, which stays where it is on the screen. */
    openFromPreview: (next: VersionSide) => {
      const card = previewCard.current!;
      kept.current = { element: card, top: card.getBoundingClientRect().top };
      open(next);
    },
    /** Chooses in the dropdown: a new template, unless one's being written already, or an approved one, by its ID. */
    choose: (value: string) => {
      if (value !== "new")
        take(
          chooseTemplate(
            templates.find((each) => String(each.id) === value)!,
            written,
          ),
        );
      else if (!writingNew) take(startNew());
    },
    discard: () => take(discard()),
    editAsNew: (one: WhatsAppTemplate) => take(editAsNew(one, templates)),
    changeTitle: (title: string) => change({ title }),
    changeParts: (of: VersionSide, parts: Partial<VariantParts>) => take(changeParts(written, approved, of, parts)),
    addVariant: (condition: string) => take(addVariant(written, approved, condition)),
    /** Takes the open variant away. */
    removeOpen: () => take(removeVariant(written, approved, side)),
    withdraw,
    deleteChosen,
    deleteError,
    findPlaces,
    uploadPicture,
    /** Sending the new words for approval: whether it's under way, or done and waiting for the page; and why it wasn't. */
    approval: {
      submit: () => {
        setSubmitError(null);
        submit();
      },
      pending: submitting || submitted,
      error: submitBroke ? copy.submitBroke : submitError,
    },
    /** For the Write card and the Preview card, which the page scrolls by. */
    writeCard: (element: HTMLElement | null) => {
      writeCard.current = element;
    },
    previewCard: (element: HTMLElement | null) => {
      previewCard.current = element;
    },
  };
}

/** What useTemplateWriter gives: a text's template, and what can be done to it. */
export type TemplateWriting = ReturnType<typeof useTemplateWriter>;
