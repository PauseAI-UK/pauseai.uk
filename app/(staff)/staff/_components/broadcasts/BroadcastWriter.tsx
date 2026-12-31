"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { FieldError } from "@/components/ui/Field";
import Numbered from "@/components/ui/Numbered";
import { useSave, useSavedChoice } from "@/components/ui/useSave";
import {
  approvalProblems,
  problemPlaces,
  rejectionWords,
  hasWords,
  consentChoice,
  eventsOf,
  onlyWithMp,
  textCost,
  sameWords,
  broadcastScheduleProblems,
  sendingDays,
  TEXT_SENDER_NAME,
  toGoing,
} from "@/lib/broadcasts/broadcasts";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { BroadcastWriterData } from "@/lib/broadcasts/pages.server";
import { afterChoices, endOfDay, pastTheirDays } from "@/lib/broadcasts/rolling";
import type { WrittenBroadcast } from "@/lib/broadcasts/written.server";
import { named } from "@/lib/email-parsing/addresses";
import { EMPTY_MAILING_DOC, isBlankMailing } from "@/lib/mailings/doc";
import { now } from "@/lib/now";
import { broadcastSenderOf } from "@/lib/organisations";
import { phoneWords } from "@/lib/phone";
import { byChannel, writerOffers } from "@/lib/providers";
import { staffTime } from "@/lib/staff-time";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import type { Channel } from "@/lib/supporters/contact-permissions";
import { mailingsCopy } from "../mailings/copy";
import { DraftTitle, TEST_NEEDS } from "../mailings/DraftWriter";
import Grid, { Card } from "../ui/Grid";
import { useTellPage } from "../ui/ResultForm";
import { StaffSentence } from "../ui/StaffMember";
import Strip from "../ui/Strip";
import BroadcastConsent from "./BroadcastConsent";
import BroadcastPreview from "./BroadcastPreview";
import own from "./Broadcasts.module.css";
import EmailWriter from "./EmailWriter";
import { realMapsContext } from "./PlaceMap";
import TemplateWriter from "./TemplateWriter";
import { useBroadcastDraft, type BroadcastWriterActions } from "./useBroadcastDraft";
import { useTemplateWriter, type TemplateWriting } from "./useTemplateWriter";
import { EmailFrom, TextFrom } from "./WriterFrom";
import WriterSend from "./WriterSend";
import WriterWhen from "./WriterWhen";
import WriterWho from "./WriterWho";

const copy = broadcastsCopy.broadcastPages;

/** What differs between an email and a text, which each says in full: what the page is called, who it's from, and its cards. */
type ChannelParts = {
  title: string;
  /** Its template, once one is chosen; null for none, as for every email. */
  templateId: number | null;
  /** Its template's writer; null for an email, which has none. */
  text: TemplateWriting | null;
  /** Whether staff have written anything, apart from what an email starts with. */
  written: boolean;
  /** Whether there's anything to preview: always an email, and a text once it has a template. */
  hasWords: boolean;
  /** Whether WhatsApp has still to approve any of its words. */
  unapproved: boolean;
  /** Who it appears from: the name, the address or number once there is one, and the two as a mail app shows them. */
  from: { name: string; address: string | null; line: string };
  /** What it costs, or null where it costs nothing for each. */
  cost: ReturnType<typeof textCost> | null;
  fromCard: ReactNode;
  writeCard: ReactNode;
};

/**
 * A draft broadcast to supporters, by email or text, on one page, in six
 * numbered cards: who it's to (BroadcastConsent, WriterWho); who it appears
 * from (EmailFrom, TextFrom); writing it, an email's subject, words and
 * files (EmailWriter), or a text's template (TemplateWriter); a preview of
 * each recipient's copy (BroadcastPreview); when it goes (WriterWhen); and
 * what will go and cost, with the button to schedule it (WriterSend),
 * greyed with the reasons while anything stops it.
 */
export default function BroadcastWriter({
  data,
  draft,
  who,
  blank = false,
  creating = false,
  chosen,
  onChannel,
  actions,
}: {
  data: BroadcastWriterData;
  draft: WrittenBroadcast;
  /** Who else it's to, as pills (BroadcastWho). */
  who: ReactNode;
  /** Before a Consent by the channel picked is chosen: everything but the Consent greyed and still (ChannelWriter). */
  blank?: boolean;
  /** New broadcast, with no draft yet: choosing its Consent makes one. */
  creating?: boolean;
  /** The channel picked, and what's told when another is (ChannelWriter). */
  chosen?: Channel | "";
  onChannel?: (channel: Channel) => void;
  actions: BroadcastWriterActions;
}) {
  const organisation = useOrganisation();
  const router = useRouter();
  const tell = useTellPage();
  const { id } = draft;
  // The channel whose Consents show: the draft's, or on New broadcast the one picked, if any.
  const ownChannel = byChannel<Channel>(draft.channel, { email: "email", text: "phone" });
  const [shown, setShown] = useState<Channel | "">(chosen ?? ownChannel);
  const show = (channel: Channel) => {
    setShown(channel);
    onChannel?.(channel);
  };
  const writer = useBroadcastDraft(draft, actions);
  const { values, body, change, saveNow, saveState, unlessStale, conflicted, restored } = writer;
  // Choosing a Consent: on New broadcast, makes the draft; on a draft, changes it, what's typed saved either side
  // of the change (alongside). The change brings the page back with its new counts (refreshStaff): it's under
  // way (`calculating`) till they're here. Till then the one picked shows as chosen, and what goes by the counts
  // waits. One that isn't made goes back to the draft's own: for a draft that's gone, or no longer one, the top of
  // the page says so, as its page takes this one's place; for one with words from elsewhere, the draft says it
  // changed elsewhere, as a save refused for that does; and if the change broke, it says so under the lists.
  const [picked, pickConsent, calculating, consentBroke] = useSavedChoice(
    undefined as string | undefined,
    async (consent: string) => {
      if (creating) {
        await actions.create(consent);
        return;
      }
      await writer.alongside(async () => {
        const result = await actions.changeConsent(id, consent);
        if (result.ok) return result.version;
        if (result.reason === "gone") tell(copy.refusals.draft.gone);
        else conflicted();
        return false;
      });
    },
    (consent) => consent,
  );
  // Another choice of what sends it is saved at once, so the page has what the new choice can send; the page isn't
  // fetched again while it won't save, as that would lose what's typed.
  const [saveProvider] = useSave(async () => {
    if (await saveNow()) router.refresh();
  });
  const text = useTemplateWriter({
    draft,
    templates: data.templates,
    written: { ...values, body },
    change,
    saveNow,
    actions,
    unlessStale,
  });
  const { approved, stands } = text;
  // Whether the page has how what sends it stands yet: just after another is chosen, the page is still the one for
  // the one before, till it comes back.
  const checked = data.sender.provider === values.provider;
  // How many more emails or texts can go today, and each day after, and so how many days this takes.
  const { remaining, daily } = data.sender;
  const days = sendingDays(data.count, remaining, daily);
  // An event message: to those going to its Event filter's events, so with none chosen, to no one yet.
  const eventMessage = toGoing(draft);
  const events = eventsOf(data.filter.params);
  const eventChoices = events.flatMap((event) => data.choices.events.find((one) => one.id === event) ?? []);
  // Keeping on adding people: what its days can count from, by its filters, and how many it goes to as it starts,
  // those past their days by now (pastTheirDays), as the sending counts them.
  const rolling = values.afterDays === null ? null : { afterDays: values.afterDays, afterWhat: values.afterWhat! };
  const offered = afterChoices(draft, data.filter.params);
  const atOnce = rolling
    ? (data.countedFrom[rolling.afterWhat] ?? []).filter((at) => pastTheirDays(new Date(at), rolling.afterDays, now()))
        .length
    : data.count;

  const emailName = draft.fromName || broadcastSenderOf(organisation).name;
  const textFrom = data.textNumber && phoneWords(data.textNumber, organisation.country);
  // A WhatsApp broadcast is called what its template is.
  const templateName = (text.template ? text.template.name : values.title).trim();
  const parts = byChannel<ChannelParts>(draft.channel, {
    email: {
      title: values.subject.trim() || copy.newTitle.email,
      templateId: null,
      text: null,
      written: !isBlankMailing(body) && JSON.stringify(body) !== JSON.stringify(writer.start),
      hasWords: true,
      unapproved: false,
      from: { name: emailName, address: draft.sentFrom, line: named(emailName, draft.sentFrom!) },
      cost: null,
      fromCard: (
        <EmailFrom
          address={draft.sentFrom!}
          name={emailName}
          provider={values.provider}
          sender={checked ? data.sender : null}
          days={days}
          onChange={(provider) => {
            change({ provider });
            saveProvider();
          }}
        />
      ),
      writeCard: (
        <EmailWriter
          id={id}
          subject={values.subject}
          body={values.body}
          restored={restored}
          data={data}
          files={{
            files: writer.attachments,
            onAdd: writer.attach,
            onRemove: writer.detach,
            problem: writer.fileProblem,
          }}
          onChange={change}
        />
      ),
    },
    text: {
      title: templateName || copy.newTitle.text,
      templateId: text.template?.id ?? null,
      text,
      written: !isBlankMailing(body),
      hasWords: text.words !== "none",
      unapproved: text.words === "new" || Boolean(values.textVersion && !stands.only.approved),
      from: { name: TEXT_SENDER_NAME, address: textFrom, line: TEXT_SENDER_NAME },
      cost: textCost(atOnce, organisation),
      fromCard: <TextFrom number={data.textNumber} remaining={remaining} days={days} />,
      writeCard: (
        <TemplateWriter
          text={text}
          offers={writerOffers(values.provider)}
          draftTemplate={draft.template?.id}
          data={data}
          restored={restored}
        />
      ),
    },
  });
  const toSubmit = parts.text?.toSubmit ?? 0;
  const textVersion = parts.text && values.textVersion;
  const problems = broadcastScheduleProblems({
    channel: draft.channel,
    provider: values.provider,
    subject: values.subject,
    title: values.title,
    body: parts.written ? body : EMPTY_MAILING_DOC,
    dueAt: values.dueAt,
    finishMinutes: values.finishMinutes,
    rolling: rolling && { ...rolling, endsAt: values.endsOn ? endOfDay(values.endsOn, organisation) : null },
    afterOffered: !rolling || offered.includes(rolling.afterWhat),
    recipients: atOnce,
    noEvents: eventMessage && events.length === 0,
    onlyWithMp: onlyWithMp(data.filter.params),
    writing: parts.hasWords,
    unknown: data.unknown,
    // Till the page has the new choice's state, as it was for the one before.
    ready: !checked || data.sender.ready,
    remaining,
    daily,
    approved: Boolean(stands.except.approved),
    sameWords: sameWords(
      body,
      approved.map((one) => one.body),
    ),
    numbered: Boolean(data.textNumber),
    sends: data.sends,
    header: values.header,
    place: values.place,
    pictureId: values.pictureId,
    buttons: values.buttons,
    textVersion: textVersion && {
      ...textVersion,
      approved: Boolean(stands.only.approved),
      sameWords: sameWords(
        textVersion.body,
        approved.map((one) => one.body),
      ),
    },
  }).filter((problem) => problem !== "cannot-send");
  // Each said once, in the first place down the page that says it (problemPlaces). Greyed, before a Consent by the
  // channel picked: that comes first, till one's picked.
  const approving = toSubmit > 0;
  // The preview says nothing for a text with no template chosen yet, but to choose one (Preview).
  const placed = problemPlaces(problems, approving, parts.hasWords || Boolean(textVersion));
  const shownProblems = [...(blank && !picked ? ["no-consent" as const] : []), ...placed.send];
  const sayAll = (some: (keyof typeof copy.problems)[]) => some.map((problem) => copy.problems[problem]);
  // Before a Consent by the channel picked, what's still to come: there, but greyed and out of reach.
  const lockable = (children: ReactNode) =>
    blank ? (
      <div inert className={own.locked}>
        {children}
      </div>
    ) : (
      children
    );
  return (
    <realMapsContext.Provider value={data.realMaps}>
      {/* While a Consent's change is under way, that in place of whether it's saved; what's not a draft yet has neither. */}
      <DraftTitle title={parts.title} saveState={calculating ? "calculating" : blank ? undefined : saveState} />
      {saveState === "conflict" && (
        <Strip tone="red" announce>
          {mailingsCopy.mailingPages.saveStates.conflict}
        </Strip>
      )}
      {text.reviewing && (
        <Strip tone="blue" waiting>
          <StaffSentence
            words={(who) => copy.awaitingApproval(who, staffTime(text.reviewing!.requestedAt, organisation))}
            email={text.reviewing.createdBy!}
          />
        </Strip>
      )}
      {stands.except.rejected && (
        <Strip tone="red">{copy.rejected(rejectionWords(stands.except.rejected.rejectedReason))}</Strip>
      )}
      <Grid>
        <Card span={6} title={<Numbered n={1}>{copy.sections.who}</Numbered>} id="who-title">
          <BroadcastConsent
            value={picked ?? (blank ? "" : consentChoice(draft))}
            channel={ownChannel}
            written={hasWords({ subject: values.subject, body, templateId: parts.templateId })}
            pending={calculating}
            pick={pickConsent}
            shown={shown}
            show={show}
            texts={data.textsSend}
            className={own.consent}
          />
          {consentBroke && <FieldError announce="alert">{staffVocabulary.notDone}</FieldError>}
          {lockable(
            <WriterWho
              data={data}
              draft={draft}
              who={who}
              audience={{ atOnce, rolling: rolling !== null, eventMessage, events: events.length }}
              blank={blank}
              calculating={calculating}
              saveNow={saveNow}
            />,
          )}
        </Card>

        {lockable(
          <>
            <Card span={6} title={<Numbered n={2}>{copy.sections.from}</Numbered>} id="from-title">
              {parts.fromCard}
            </Card>

            <Card
              span={6}
              title={<Numbered n={3}>{copy.sections.write}</Numbered>}
              id="write-title"
              className={own.write}
              ref={text.writeCard}
            >
              {parts.writeCard}
            </Card>

            <Card
              span={6}
              title={<Numbered n={4}>{approving ? copy.previewNew : copy.sections.preview}</Numbered>}
              id="preview-title"
              ref={text.previewCard}
            >
              <BroadcastPreview
                data={data}
                draft={draft}
                body={body}
                text={parts.text}
                subject={values.subject}
                from={parts.from.line}
                approval={{
                  disabled: !parts.written || approvalProblems(problems).length > 0 || !data.sends,
                  problems: sayAll(placed.approval),
                }}
                needs={problems.filter((problem) => TEST_NEEDS.includes(problem))}
                said={sayAll(placed.preview)}
                dueAt={values.dueAt}
                linkCard={actions.linkCard}
                sendTest={async (meets, to) => {
                  // The test is of the draft as saved, so what's typed goes first, and none goes while it won't save.
                  if (!(await saveNow())) return undefined;
                  const result = await unlessStale(actions.sendTest(id, meets, to));
                  if (result?.ok) return result.to;
                  // A draft that's gone has its page's top say so, as that page takes this one's place.
                  if (result?.reason === "gone") tell(copy.refusals.draft.gone);
                  return undefined;
                }}
              />
            </Card>

            <Card span={6} title={<Numbered n={5}>{copy.sections.when}</Numbered>} id="when-title">
              <WriterWhen
                draft={draft}
                values={values}
                rolling={rolling}
                offered={offered}
                events={eventChoices}
                unapproved={parts.unapproved}
                change={change}
              />
            </Card>

            <Card span={6} title={<Numbered n={6}>{copy.sections.send}</Numbered>} id="send-title">
              <WriterSend
                id={id}
                channel={draft.channel}
                count={data.count}
                atOnce={atOnce}
                rolling={rolling}
                dueAt={values.dueAt}
                endsOn={values.endsOn}
                cost={parts.cost}
                from={parts.from}
                provider={values.provider}
                problems={shownProblems}
                toSubmit={toSubmit}
                disabled={problems.length > 0 || !data.sends || calculating}
                saveNow={saveNow}
                schedule={() => actions.schedule(id, writer.version.current)}
                stale={writer.stale}
                conflicted={conflicted}
                deleteDraft={actions.deleteDraft}
              />
            </Card>
          </>,
        )}
      </Grid>
    </realMapsContext.Provider>
  );
}
