"use client";

import type { JSONContent } from "@tiptap/react";
import { useCallback, useEffect, useId, useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Controls";
import { Field, FieldError, Hint } from "@/components/ui/Field";
import { Muted } from "@/components/ui/Text";
import { useSave } from "@/components/ui/useSave";
import { rejectionWords } from "@/lib/broadcasts/broadcasts";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { firstLink } from "@/lib/broadcasts/link-card";
import type { BroadcastWriterData } from "@/lib/broadcasts/pages.server";
import { partsOf, type VariantParts, type VersionSide } from "@/lib/broadcasts/template-choice";
import type { TemplateUses, WhatsAppTemplate, WhatsAppVariant } from "@/lib/broadcasts/written.server";
import type { MailingDoc } from "@/lib/mailings/doc";
import type { MailingChoice } from "@/lib/mailings/fields";
import type { Organisation } from "@/lib/organisations";
import { staffMemberText } from "@/lib/staff-member";
import { staffDate } from "@/lib/staff-time";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import ConditionMenu from "../mailings/ConditionMenu";
import MailingEditor from "../mailings/MailingEditor";
import { MailingLetter } from "../mailings/MailingLetter";
import styles from "../mailings/MailingWriter.module.css";
import Alert from "../ui/Alert";
import { ARMED_FOR, DeleteTwice } from "../ui/DeleteTwice";
import MenuSelect, { type MenuOption } from "../ui/MenuSelect";
import { StaffSentence } from "../ui/StaffMember";
import Strip from "../ui/Strip";
import own from "./Broadcasts.module.css";
import TextButtons from "./TextButtons";
import TextTop from "./TextTop";
import TextVersions from "./TextVersions";
import TwoVariants from "./TwoVariants";
import type { TemplateWriting } from "./useTemplateWriter";
import { writerOffers, type Provider } from "@/lib/providers";

const copy = broadcastsCopy.broadcastPages;

/**
 * A template in the dropdown: its facts, on a line under its name: who made it; when it was last sent and to how many, or
 * else when it's first scheduled for, or else when it was approved, as being
 * sent or scheduled says it was; and how many other drafts have it (`uses`),
 * if any do; or a tag saying nothing ever has.
 */
export function templateOption(
  template: WhatsAppTemplate,
  uses: TemplateUses,
  organisation: Organisation,
): Pick<MenuOption, "tag" | "facts"> {
  const facts = copy.templateFacts;
  const by = template.createdBy ? staffMemberText(template.createdBy) : copy.templateMadeIn;
  if (!template.lastUsedAt && uses.sent + uses.scheduled + uses.drafts === 0) {
    return { tag: facts.unused, facts: [by, facts.approved(staffDate(template.approvedAt!, organisation))] };
  }
  return {
    facts: [
      by,
      template.lastUsedAt
        ? facts.used(staffDate(template.lastUsedAt, organisation), template.lastUsedTo)
        : template.nextScheduledAt
          ? facts.scheduled(staffDate(template.nextScheduledAt, organisation))
          : facts.approved(staffDate(template.approvedAt!, organisation)),
      ...(uses.drafts ? [facts.drafts(uses.drafts)] : []),
    ],
  };
}

/**
 * A quiet button pressed twice, as a delete is: the first press turns it
 * red, asking for the second (`sure`), which does it (`onConfirm`); it turns
 * back unless that comes within ARMED_FOR, or focus goes elsewhere. Red and
 * pending while what it does is under way (`pending`).
 */
function PressTwice({
  label,
  sure,
  pending = false,
  onConfirm,
}: {
  label: string;
  sure: string;
  pending?: boolean;
  onConfirm: () => void;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), ARMED_FOR);
    return () => clearTimeout(timer);
  }, [armed]);
  return armed || pending ? (
    <Button
      variant="danger"
      size="small"
      fit
      autoFocus
      pending={pending}
      onBlur={() => setArmed(false)}
      onClick={() => {
        setArmed(false);
        onConfirm();
      }}
    >
      {sure}
    </Button>
  ) : (
    <Button variant="ghost" size="small" fit onClick={() => setArmed(true)}>
      {label}
    </Button>
  );
}

/**
 * Under words WhatsApp is reviewing: who sent them, and when, and the button
 * that takes them back to change them, pressed twice. If taking them back
 * throws, or never arrives, it says so under the button, in the kit's words.
 */
function TemplateWithdraw({ template, withdraw }: { template: WhatsAppVariant; withdraw: () => Promise<void> }) {
  const organisation = useOrganisation();
  const [take, withdrawing, broke] = useSave(withdraw);
  return (
    <>
      {/* Who asked, and when, as an approved template's line says who made it; always someone, as they're sent from here. */}
      <Muted>
        <StaffSentence
          words={(who) => copy.templatePending(who, staffDate(template.requestedAt, organisation))}
          email={template.createdBy!}
        />
      </Muted>
      <div>
        <PressTwice
          label={copy.withdrawTemplate}
          sure={copy.withdrawSure}
          pending={withdrawing}
          onConfirm={() => take()}
        />
        {broke && <FieldError announce="alert">{staffVocabulary.notDone}</FieldError>}
      </div>
    </>
  );
}

/**
 * The text's own new words that WhatsApp is reviewing: their name and words
 * as they were sent, which can't be changed while it does, then taking them
 * back (TemplateWithdraw).
 */
function TemplatePending({
  template,
  fields,
  withdraw,
}: {
  template: WhatsAppVariant;
  /** Each field's words, by its ID (wordsOf). */
  fields: Record<string, string>;
  withdraw: () => Promise<void>;
}) {
  return (
    <>
      {/* As sent: its name and its words, each under its label, as when they were written. */}
      <div className={styles.letter}>
        <p className={styles.label}>{copy.templateName}</p>
        <p className={own.sentValue}>{template.name}</p>
      </div>
      <div className={styles.letter}>
        <p className={styles.label}>{copy.templateWords}</p>
        <MailingLetter doc={template.body} fields={fields} />
      </div>
      <TemplateWithdraw template={template} withdraw={withdraw} />
    </>
  );
}

/** Each field's words, by its ID, as the writer's choices name them. */
const wordsOf = (fields: MailingChoice[]): Record<string, string> =>
  Object.fromEntries(fields.map((field) => [field.id, field.label]));

/** What the open variant shows of its words: an editor, the words fixed, or nothing, as the page shows them elsewhere. */
type WordsShown = "editor" | "fixed" | "none";

/**
 * A text's Write card: its template, chosen in a dropdown of the approved
 * ones, or a new one written here; what can be done to it, such as deleting
 * one nothing else has; and its header, words and buttons, for each of its
 * variants. While WhatsApp reviews new words they're as sent, with a button
 * to take them back.
 */
export default function TemplateWriter({
  text,
  provider,
  draftTemplate,
  data,
  restored,
}: {
  text: TemplateWriting;
  /** What sends the broadcast, a text provider, whose features the writer offers (writerOffers). */
  provider: Provider;
  /** The template the draft has saved, by its ID, which its uses count. */
  draftTemplate: number | undefined;
  data: Pick<BroadcastWriterData, "templates" | "conditions" | "fields" | "count">;
  /** Counts what a reload put back, as an editor reads its words once, so is made anew for it (useDraftWriter). */
  restored: number;
}) {
  const organisation = useOrganisation();
  const picker = useId();
  const wordsLabel = useId();
  const { template, stands, reviewing, writingNew, written, side } = text;
  const { textVersion } = written;
  const offers = writerOffers(provider);
  const { waiting } = stands.except;
  const fields = wordsOf(data.fields);
  // The variant open: the default one is the only one till there's a conditional one.
  const open: VersionSide = textVersion ? side : "except";
  const parts = partsOf(written, open);
  const stand = stands[open];
  const change = (changes: Partial<VariantParts>) => text.changeParts(open, changes);
  // The default variant is fixed, too, with nothing chosen yet to have a header or buttons of its own.
  const fixed = stand.fixed || (open === "except" && !writingNew);
  // A template's words are in the preview, and those WhatsApp is reviewing over the tabs: the default variant's show
  // here only beside the conditional one's.
  const shown: WordsShown = !fixed
    ? "editor"
    : open === "only" || (stands.except.chosen && textVersion)
      ? "fixed"
      : "none";

  const condition = data.conditions.find((one) => one.id === textVersion?.condition);
  const covers = condition?.covers ?? 0;
  // Who a conditional variant is for, as its tab says it, or its condition where the site has no words for it.
  const conditionWords = (id: string) => data.conditions.find((one) => one.id === id)?.label ?? id;
  // Beside the words, where an email has its parts: a conditional variant, and nothing once it has one, as a text has
  // one at most.
  // Who gets which words, as its provider has it: a second version for those who meet one condition.
  const versionMenu = {
    "one-condition": (
      <ConditionMenu not={false} conditions={data.conditions} recipients={data.count} choose={text.addVariant} />
    ),
  }[offers.versions];
  const addVariant = !textVersion && versionMenu;

  // As the page has them, this draft has its template saved: how many others have each.
  const others = (one: WhatsAppTemplate): TemplateUses =>
    draftTemplate === one.id ? { ...one.uses, drafts: one.uses.drafts - 1 } : one.uses;
  const unused = (one: WhatsAppTemplate) => Object.values(others(one)).every((n) => n === 0);

  // A picture pasted in Write, for the picture box of the variant it's for to upload.
  const [pasted, setPasted] = useState<{ side: VersionSide; file: File } | null>(null);
  const pastedTaken = useCallback(() => setPasted(null), []);
  // A picture pasted anywhere in Write, words and all, is the open variant's header, as words can't hold one; but
  // not where its header is fixed as another kind, or WhatsApp is reviewing it.
  const pastePicture = (event: React.ClipboardEvent) => {
    const file = [...event.clipboardData.files].find((one) => one.type.startsWith("image/"));
    if (!file) return;
    event.preventDefault();
    if (stand.waiting || (fixed && parts.header !== "image")) return;
    // Its header a picture, whose box uploads it as one chosen there, saying there what's wrong with it.
    if (parts.header !== "image") change({ header: "image" });
    setPasted({ side: open, file });
  };

  // Made anew for each variant, as each has its own boxes, half filled in or not.
  const variant = (
    <div key={open} className={textVersion ? `${own.textWords} ${own.versionWords}` : own.textWords}>
      {/* WhatsApp rejected the conditional variant's words: why, till they're sent again. The default one's are said at
          the top of the page. */}
      {open === "only" && stand.rejected && (
        <Strip tone="red">{copy.rejected(rejectionWords(stand.rejected.rejectedReason))}</Strip>
      )}
      <TextTop
        header={parts.header}
        place={parts.place}
        pictureId={parts.pictureId}
        link={firstLink(parts.body.content)}
        onChange={change}
        findPlaces={text.findPlaces}
        uploadPicture={text.uploadPicture}
        offers={offers}
        fixed={fixed}
        pasted={pasted?.side === open ? pasted.file : null}
        onPastedTaken={pastedTaken}
      />
      {shown !== "none" && (
        <div className={styles.letter}>
          <p id={wordsLabel} className={styles.label}>
            {copy.templateWords}
          </p>
          {shown === "fixed" ? (
            <MailingLetter doc={parts.body} fields={fields} />
          ) : (
            <MailingEditor
              key={`${restored}-${open === "only" ? textVersion!.condition : text.ownKey}`}
              initial={parts.body as JSONContent}
              onChange={(doc) => change({ body: doc as MailingDoc })}
              fields={data.fields}
              conditions={data.conditions}
              whatsApp
              textParts={addVariant}
              recipients={data.count}
              labelledBy={wordsLabel}
            />
          )}
          {shown === "editor" && open === "except" && <Hint>{copy.newTemplateHint}</Hint>}
        </div>
      )}
      <TextButtons
        buttons={parts.buttons}
        onChange={(buttons) => change({ buttons })}
        offered={offers.buttons}
        fixed={fixed}
      />
      {/* With the default variant's words WhatsApp's too, they're taken back there, together. */}
      {open === "only" && stand.waiting && !waiting && (
        <TemplateWithdraw template={stand.waiting} withdraw={text.withdraw} />
      )}
    </div>
  );

  return (
    <div className={own.textWords} onPasteCapture={pastePicture}>
      {/* An approved template, each with who made it, when, and how much it's used, or new words, the last choice; while
          WhatsApp reviews new words, they stay chosen. Beside it, what can be done to the template chosen: its words as
          a new template, and deleting it while nothing else has it; or for a new template being written, discarding it. */}
      <div className={own.templateRow}>
        <div className={styles.sender}>
          <MenuSelect
            id={picker}
            label={copy.templateLabel}
            placeholder={copy.pickTemplate}
            value={template ? String(template.id) : writingNew ? "new" : ""}
            disabled={Boolean(reviewing) || text.held}
            // A template with two variants is marked so, in place of a tag.
            options={data.templates.map((one) => ({
              value: String(one.id),
              label: one.name,
              ...templateOption(one, others(one), organisation),
              ...(one.condition !== null && { mark: <TwoVariants who={conditionWords(one.condition)} /> }),
            }))}
            last={{ value: "new", label: copy.newTemplate }}
            onChange={text.choose}
          />
        </div>
        {template ? (
          <div className={own.templateActions}>
            <Button variant="ghost" size="small" fit onClick={() => text.editAsNew(template)}>
              {copy.editTemplate}
            </Button>
            {unused(template) && (
              <DeleteTwice
                name="template"
                value={String(template.id)}
                label={copy.deleteTemplate}
                again={staffVocabulary.deleteItShort}
                action={() => text.deleteChosen(template)}
                says={{}}
              />
            )}
          </div>
        ) : (
          text.held && (
            <PressTwice label={copy.discardTemplate} sure={staffVocabulary.deleteItShort} onConfirm={text.discard} />
          )
        )}
      </div>
      {text.deleteError && <Alert>{text.deleteError}</Alert>}
      {writingNew && waiting && <TemplatePending template={waiting} fields={fields} withdraw={text.withdraw} />}
      {/* What they're called in the list of templates, once approved, and what the broadcast is. */}
      {writingNew && !waiting && (
        <Field label={copy.templateName} className={styles.sender}>
          <TextInput value={written.title} onChange={(event) => text.changeTitle(event.target.value)} />
        </Field>
      )}
      {textVersion ? (
        <TextVersions
          who={conditionWords(textVersion.condition)}
          counts={{ only: covers, except: data.count - covers }}
          open={side}
          onOpen={text.open}
          templates={text.toSubmit}
          // Not while WhatsApp is reviewing either version's words, which making one the whole text would change.
          onRemove={reviewing ? undefined : text.removeOpen}
        >
          {variant}
        </TextVersions>
      ) : (
        (text.words !== "none" || writingNew) && variant
      )}
      {/* With an approved variant's words, there's no editor to have the parts beside it: they come after its header
          and buttons. */}
      {stands.except.chosen && !textVersion && <div className={own.textParts}>{addVariant}</div>}
    </div>
  );
}
