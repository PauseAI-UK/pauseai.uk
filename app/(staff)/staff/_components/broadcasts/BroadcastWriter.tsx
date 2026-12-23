"use client";

import { byChannel, isChat, PROVIDERS, providersOn, type Provider } from "@/lib/providers";
import { broadcastSenderOf, localeOf } from "@/lib/organisations";
import { useOrganisation } from "@/components/layout/Organisation";
import type { JSONContent } from "@tiptap/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { TEMPLATE_FOOTER } from "@/lib/broadcasts/whatsapp-template";
import { useEffect, useEffectEvent, useId, useMemo, useState, type ReactNode } from "react";
import { Button, ButtonAnchor } from "@/components/ui/Button";
import { Select, TextInput } from "@/components/ui/Controls";
import { useSave, useSavedChoice } from "@/components/ui/useSave";
import type { FormResult } from "@/lib/form-result";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { Field, FieldError } from "@/components/ui/Field";
import { Muted } from "@/components/ui/Text";
import { useLeaving } from "@/components/ui/useLeaving";
import { now } from "@/lib/now";
import { looksLikeEmail } from "@/lib/email-address";
import { leavePage } from "@/lib/leave-page.client";
import {
  checkMailingDoc,
  conditionsIn,
  EMPTY_MAILING_DOC,
  fieldsIn,
  isBlankMailing,
  letterFor,
  plainCondition,
  type MailingDoc,
} from "@/lib/mailings/doc";
import { named } from "@/lib/email-parsing/addresses";
import type { NotTaken, TemplateRefusal } from "@/lib/broadcasts/drafts.server";
import type { WhatsAppVariant, WrittenBroadcast } from "@/lib/broadcasts/written.server";
import type { BroadcastWriterData } from "@/lib/broadcasts/pages.server";
import { filtersPath } from "@/lib/list-params";
import { earliestRun, staffWhen, sendsAt, staffClock, staffTime } from "@/lib/staff-time";
import type { Channel } from "@/lib/supporters/contact-permissions";
import {
  approvalProblems,
  problemPlaces,
  rejectionWords,
  bodyFor,
  broadcastStart,
  fakeRecipient,
  HAS_MP,
  hasField,
  isMpStanding,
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
import {
  DraftTitle,
  DueSection,
  ProblemList,
  ScheduleButton,
  TEST_NEEDS,
  TestSent,
  useDraftWriter,
  type DraftActions,
  type SaveRefusal,
} from "../mailings/DraftWriter";
import Alert from "../ui/Alert";
import { useTellPage } from "../ui/ResultForm";
import { DeleteDraft } from "../mailings/MailingButtons";
import MailingEditor from "../mailings/MailingEditor";
import { conditionLabels } from "@/lib/mailings/fields";
import { inOrder, MOST_PICTURE_BYTES, type TextButton, type TextPlace } from "@/lib/broadcasts/text-parts";
import type { VersionStanding } from "@/lib/broadcasts/version-standing";
import { pictureSource } from "./TextTop";
import TemplateWriter from "./TemplateWriter";
import { useTemplateWriter, type TemplateActions, type UnlessStale } from "./useTemplateWriter";
import type { TextWords, WrittenText } from "@/lib/broadcasts/template-choice";
import { realMapsContext } from "./PlaceMap";
import MailingFiles from "../mailings/MailingFiles";
import BroadcastConsent from "./BroadcastConsent";
import { othersThanConsent } from "../supporters/SupporterFilters";
import { MailingLetter } from "../mailings/MailingLetter";
import TextBubble, { type TextDoc } from "./TextBubble";
import { cardLink, firstLink, mapsLink, type LinkCard } from "@/lib/broadcasts/link-card";
import { BandFact, Facts } from "../ui/Band";
import Grid, { Card } from "../ui/Grid";
import NotIcon from "../ui/NotIcon";
import { partButton, partButtonWords } from "../mailings/PartBox";
import Strip from "../ui/Strip";
import { DraftFinish } from "./BroadcastTimes";
import { HowItGoes, RollingRows } from "./RollingTimes";
import {
  afterChoices,
  endOfDay,
  eventsLastDay,
  firstAfter,
  lastDay,
  pastTheirDays,
  type AfterWhat,
} from "@/lib/broadcasts/rolling";
import { shortDay, today } from "@/lib/calendar-days";
import Numbered from "@/components/ui/Numbered";
import IconText from "../ui/IconText";
import { phoneWords } from "@/lib/phone";
import styles from "../mailings/MailingWriter.module.css";
import own from "./Broadcasts.module.css";
import { mailingsCopy } from "../mailings/copy";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { StaffSentence } from "../ui/StaffMember";

const copy = broadcastsCopy.broadcastPages;

/** What can send an email, in the order they're offered. */
const EMAIL_PROVIDERS = providersOn("email");

/** What a broadcast's page can change: a text's template, whose words are an email's too (`body`), and the rest. */
type Changes = WrittenText & {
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

/** How long WhatsApp can take to approve a template: a text due sooner than this, on one it hasn't, is warned of it. */
const APPROVAL_MS = 24 * 60 * 60 * 1000;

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
    /** The places a Google Maps link or words point at, for a text's map. */
    findPlaces: (input: string) => Promise<FormResult<never, { places: TextPlace[] }>>;
    /** Keeps a picture for a text's top, from a form with its file. */
    uploadPicture: (form: FormData) => Promise<FormResult<"not-picture" | "too-big", { pictureId: string }>>;
  };

/** How a draft's words stand: an email's own, or a text's (TextWords). */
type Words = "email" | TextWords;

/** A version's footer in the preview: its template's, as it went to WhatsApp, or for new words, the one they'd go with. */
const footerOf = (stand: VersionStanding<WhatsAppVariant>): string =>
  (stand.approved ?? stand.waiting)?.footer ?? TEMPLATE_FOOTER;

/** How long the words' link must stay the same before its page is asked for its card, so typing it doesn't ask for each letter. */
const CARD_PAUSE_MS = 600;

/**
 * A text's bubble, with the card WhatsApp shows for its link (cardLink) once
 * its page has said what goes on it; each link asked about once. Under it, a
 * warning when the first link in its words is to Google Maps, whose card
 * WhatsApp breaks (mapsLink).
 */
function TextPreview({
  words,
  footer,
  time,
  linkCard,
  place,
  picture,
  buttons,
}: {
  words: TextDoc;
  footer: string;
  time: string;
  linkCard: BroadcastWriterActions["linkCard"];
  /** The place its map shows, or where its picture is, in place of its link's card. */
  place: TextPlace | null;
  picture: string | null;
  /** Its buttons, in WhatsApp's order (inOrder). */
  buttons: TextButton[];
}) {
  const link = cardLink(words.content, buttons);
  const wordsLink = firstLink(words.content);
  const [cards, setCards] = useState<Record<string, LinkCard | null>>({});
  // A link whose page couldn't be asked has no card, as one whose page has nothing to show.
  const [ask] = useSave(linkCard, { done: ({ card }, url) => setCards((known) => ({ ...known, [url]: card })) });
  const askFor = useEffectEvent(ask);
  useEffect(() => {
    if (!link || link in cards) return;
    const timer = setTimeout(() => askFor(link), CARD_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [link, cards]);
  return (
    <>
      <TextBubble
        words={words}
        card={link ? cards[link] : null}
        place={place}
        picture={picture}
        buttons={buttons}
        footer={footer}
        time={time}
      />
      {wordsLink && !place && mapsLink(wordsLink) && <Alert tone="amber">{copy.mapsFirst}</Alert>}
    </>
  );
}

/**
 * Each recipient's copy, as they'll get it: an email as a mail app shows
 * it, or a text as a bubble. Over it, a button for each field the words use
 * and each condition of their parts, pressed for those who have or meet it,
 * each press choosing a recipient like that. With no one like that, no
 * copy, as there's no one to fill it in for. Under it, for new words,
 * sending them for approval (`approval`), as a test copy can only go once
 * WhatsApp has approved them; then a test copy.
 */
function BroadcastPreview({
  data,
  draft,
  body,
  words,
  subject,
  from,
  provider,
  needs,
  said,
  dueAt,
  sendTest,
  linkCard,
  footer,
  approval,
  top,
  textVersion,
}: {
  data: BroadcastWriterData;
  draft: WrittenBroadcast;
  body: MailingDoc;
  words: Words;
  /** A text's place, if its top is a map, or where its picture is, if it's a picture; and its buttons, in WhatsApp's order. */
  top: { place: TextPlace | null; picture: string | null; buttons: TextButton[] };
  /**
   * A text's second version, with the same, for those who meet its
   * condition; and whether the made-up recipient does (`met`), as the
   * writer's open tab says, which the toggle for it changes (`onMet`).
   */
  textVersion?: {
    condition: string;
    body: MailingDoc;
    words: Words;
    footer: string;
    place: TextPlace | null;
    picture: string | null;
    buttons: TextButton[];
    met: boolean;
    onMet: (met: boolean) => void;
  } | null;
  /** A text's footer: its chosen template's, as it went to WhatsApp, or for new words, the one they'd go with. */
  footer: string;
  subject: string;
  from: string;
  /** What sends an email, and its test copy. */
  provider: Provider;
  /** What it still needs before there's something to test, which stops Send test. */
  needs: string[];
  /** What the preview says is wrong, under Send test (problemPlaces). */
  said: string[];
  dueAt: Date | null;
  /** Sends `to` a test copy for a recipient meeting `meets`; says where it went, or nothing if it didn't go. */
  sendTest: (meets: string[], to: string) => Promise<string | undefined>;
  approval?: ReactNode;
  linkCard: BroadcastWriterActions["linkCard"];
}) {
  const organisation = useOrganisation();
  const email = !isChat(draft.channel);
  const testId = useId();
  const findLabel = useId();
  const [testTo, setTestTo] = useState(email ? data.me : "");
  // Each button's answer: unpressed, the made-up recipient lacks that field or condition.
  const [lacks, setLacks] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<{ to?: string } | undefined>();
  // `broke`: sending it threw, or never arrived, which reads as the test copy not having gone.
  const [send, sending, broke] = useSave(sendTest, { done: (to) => setSent({ to }) });
  if (words === "none" && !textVersion) return <p className={styles.noEmail}>{copy.chooseTemplate}</p>;
  const conditions = [...conditionsIn(body).map(plainCondition), ...(textVersion ? [textVersion.condition] : [])];
  // Whether they have an MP is a button too where a part is about where their MP stands, which says nothing of one
  // with no MP (bodyFor). Where the filter finds only those with an MP, everyone has one, so it's no button.
  const everyone = onlyWithMp(data.filter.params) ? [HAS_MP] : [];
  const used = [
    ...new Set([
      ...fieldsIn(body).map(hasField),
      ...(textVersion ? fieldsIn(textVersion.body).map(hasField) : []),
      ...(conditions.some(isMpStanding) ? [HAS_MP] : []),
      ...conditions,
    ]),
  ].filter((c) => !everyone.includes(c) || c === textVersion?.condition);
  // The second version's condition is met as the writer's open tab says.
  const meets = Object.fromEntries(used.map((c) => [c, c === textVersion?.condition ? textVersion.met : !lacks[c]]));
  // The version the made-up recipient gets: the second one, if they meet its condition.
  const theirs = textVersion?.met ? textVersion : { body, words, footer, ...top };
  const met = [...everyone, ...used.filter((c) => meets[c])];
  const recipient = fakeRecipient(met, draft.channel, [
    ...fieldsIn(body),
    ...(textVersion ? fieldsIn(textVersion.body) : []),
  ]);
  // Of the one made-up recipient, so "have a first name"; a part's own words where a condition has none here.
  const labels: Partial<Record<string, string>> = { ...conditionLabels(data.conditions), ...copy.previewCases };
  const toggle = (condition: string) => {
    if (condition === textVersion?.condition) textVersion.onMet(!textVersion.met);
    else setLacks({ ...lacks, [condition]: meets[condition] });
    setSent(undefined);
  };
  const canTest =
    needs.length === 0 &&
    (email ? looksLikeEmail(testTo.trim()) : theirs.words === "chosen" && data.sends && testTo.trim());
  const testNote = email
    ? PROVIDERS[provider].words.testVia(broadcastSenderOf(organisation).email)
    : !data.sends || !data.textNumber
      ? copy.testVia.textOff
      : theirs.words === "chosen"
        ? PROVIDERS[provider].words.testVia(phoneWords(data.textNumber, organisation.country))
        : copy.testVia.textNew;
  // How the last test copy went: one whose send broke didn't go, whatever the one before it did.
  const testLine = broke ? copy.testFailed : sent && (sent.to ? copy.testSent(sent.to) : copy.testFailed);
  return (
    <>
      {used.length > 0 && (
        <div className={styles.find}>
          <p id={findLabel} className={styles.label}>
            {copy.findRecipient}
          </p>
          <ul className={styles.toggles} aria-labelledby={findLabel}>
            {used.map((condition) => (
              <li key={condition}>
                <button
                  type="button"
                  aria-pressed={meets[condition]}
                  className={partButton(!meets[condition])}
                  onClick={() => toggle(condition)}
                >
                  {!meets[condition] && <NotIcon />}
                  <span className={partButtonWords}>{labels[condition] ?? condition}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {email ? (
        <div className={styles.email}>
          <dl className={styles.headers}>
            <dt>{copy.headers.from}</dt>
            <dd>{from}</dd>
            <dt>{copy.headers.to}</dt>
            <dd>{`${recipient.name} <${recipient.address}>`}</dd>
            <dt>{copy.subject}</dt>
            <dd>
              <strong>{subject}</strong>
            </dd>
          </dl>
          <MailingLetter doc={letterFor(bodyFor(body, recipient), recipient)} />
        </div>
      ) : (
        <TextPreview
          words={letterFor(theirs.body, recipient)}
          footer={theirs.footer}
          time={staffClock(sendsAt(dueAt ?? earliestRun()), organisation)}
          linkCard={linkCard}
          place={theirs.place}
          picture={theirs.picture}
          buttons={theirs.buttons}
        />
      )}
      {approval}

      <div className={styles.test}>
        <div className={styles.testRow}>
          <label htmlFor={testId} className={styles.testLabel}>
            {copy.testTo}
          </label>
          <span className={styles.testTo}>
            <TextInput
              id={testId}
              type={email ? "email" : "tel"}
              value={testTo}
              onChange={(event) => setTestTo(event.target.value)}
            />
          </span>
          <Button variant="primary" fit disabled={!canTest} pending={sending} onClick={() => send(met, testTo.trim())}>
            {copy.sendTest}
          </Button>
        </div>
        <Muted>{testNote}</Muted>
        <TestSent line={testLine} sent={!broke && Boolean(sent?.to)} />
        <ProblemList problems={said} />
      </div>
    </>
  );
}

/**
 * A draft broadcast to supporters, by email or text, on one page, in six
 * numbered sections: who it's to, what they said yes to apart from the
 * other filters' pills, with Change who, and who's left out; writing it, an email's subject, words and files, or a text's template;
 * a preview of each recipient's copy; who it appears from; when it goes,
 * and for a text when it stops; and what will go and cost, with the button to
 * schedule it, greyed with the reasons while anything stops it.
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
  const label = useId();
  const email = !isChat(draft.channel);
  const { id } = draft;
  const start = broadcastStart(organisation.name);
  const tell = useTellPage();
  // The channel whose Consents show: the draft's, or on New broadcast the one picked, if any.
  const [shown, setShown] = useState<Channel | "">(chosen ?? (email ? "email" : "phone"));
  const show = (channel: Channel) => {
    setShown(channel);
    onChannel?.(channel);
  };
  // An email with nothing written yet starts with a greeting and a signature, saved with its first change.
  const [fresh] = useState<Partial<Changes>>(() =>
    email && !draft.subject && isBlankMailing(draft.body) ? { body: start } : {},
  );
  const {
    values,
    change,
    saveNow,
    alongside,
    saveState,
    version,
    attachments,
    attach,
    detach,
    fileProblem,
    stale,
    conflicted,
    restored,
  } = useDraftWriter<Changes>({
    id,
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
  /**
   * What one of the writer's actions answers; nothing from one the site no
   * longer has, which leaves the draft outdated, as the page says over it
   * (`stale`).
   */
  const unlessStale: UnlessStale = (answer) =>
    answer.catch((error: unknown) => {
      if (stale(error)) return undefined;
      throw error;
    });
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
      await alongside(async () => {
        const result = await actions.changeConsent(id, consent);
        if (result.ok) return result.version;
        if (result.reason === "gone") tell(copy.refusals.draft.gone);
        else conflicted();
        return false;
      });
    },
    (consent) => consent,
  );
  const [choosing, choose, stayChoosing] = useLeaving();
  // Another choice of what sends it is saved at once, so the page has what the new choice can send; the page isn't
  // fetched again while it won't save, as that would lose what's typed.
  const [saveProvider] = useSave(async () => {
    if (await saveNow()) router.refresh();
  });
  // Why Schedule didn't just now, where the draft doesn't say it elsewhere: an alert under the button.
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const body = useMemo(() => checkMailingDoc(values.body) ?? EMPTY_MAILING_DOC, [values.body]);
  const text = useTemplateWriter({
    draft,
    templates: data.templates,
    written: { ...values, body },
    change,
    saveNow,
    actions,
    unlessStale,
  });
  const { approved, stands, template } = text;
  // An email has no template, so no second version, and nothing to send for approval.
  const textVersion = email ? null : values.textVersion;
  const words: Words = email ? "email" : text.words;
  const toSubmit = email ? 0 : text.toSubmit;
  const written = email
    ? !isBlankMailing(body) && JSON.stringify(body) !== JSON.stringify(start)
    : !isBlankMailing(body);
  // Whether the page has how what sends it stands yet: just after another is chosen, the page is still the one for
  // the one before, till it comes back.
  const checked = data.sender.provider === values.provider;
  // How many more emails or texts can go today, and each day after, and so how many days this takes.
  const { remaining, daily } = data.sender;
  const days = sendingDays(data.count, remaining, daily);
  // An event message: to those going to its Event filter's events, so with none chosen, to no one yet.
  const eventMessage = toGoing(draft);
  const events = eventsOf(data.filter.params);
  const noEvents = eventMessage && events.length === 0;
  // Keeping on adding people: what its days can count from, by its filters, and how many it goes to as it starts,
  // those past their days by now (pastTheirDays), as the sending counts them.
  const rolling = values.afterDays === null ? null : { afterDays: values.afterDays, afterWhat: values.afterWhat! };
  const offered = afterChoices(draft, data.filter.params);
  const atOnce = rolling
    ? (data.countedFrom[rolling.afterWhat] ?? []).filter((at) => pastTheirDays(new Date(at), rolling.afterDays, now()))
        .length
    : data.count;
  // When those not yet past their days get it, as Send says.
  const rollingThen = rolling ? copy.rolling.thenWho(rolling.afterWhat, rolling.afterDays) : undefined;
  // Its Event filter's events, by name, as the sentence names them.
  const eventChoices = events.flatMap((event) => data.choices.events.find((one) => one.id === event) ?? []);
  const eventNames = eventChoices.map((event) => event.name);
  // An event message, made rolling, adds no one after its events: its last day starts as their last day.
  const eventsEnd = eventMessage ? eventsLastDay(eventChoices, today(organisation.timeZone), organisation) : null;
  // A change to whether it keeps adding people says all three of its parts, as the save takes them together.
  const changeRolling = (changes: Partial<Pick<Changes, "afterDays" | "afterWhat" | "endsOn">>) =>
    change({ afterDays: values.afterDays, afterWhat: values.afterWhat, endsOn: values.endsOn, ...changes });
  const problems = broadcastScheduleProblems({
    channel: draft.channel,
    subject: values.subject,
    title: values.title,
    body: written ? body : EMPTY_MAILING_DOC,
    dueAt: values.dueAt,
    finishMinutes: values.finishMinutes,
    rolling: rolling && { ...rolling, endsAt: values.endsOn ? endOfDay(values.endsOn, organisation) : null },
    afterOffered: !rolling || offered.includes(rolling.afterWhat),
    recipients: atOnce,
    noEvents,
    onlyWithMp: onlyWithMp(data.filter.params),
    writing: words !== "none",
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
  const placed = problemPlaces(problems, approving, words !== "none" || Boolean(textVersion));
  const shownProblems = [...(blank && !picked ? ["no-consent" as const] : []), ...placed.send];
  // A text with a version WhatsApp hasn't approved yet: new words, or ones it's reviewing.
  const unapproved = !email && (words === "new" || Boolean(textVersion && !stands.only.approved));
  const fromName = email ? draft.fromName || broadcastSenderOf(organisation).name : TEXT_SENDER_NAME;
  const fromLine = email ? named(fromName, draft.sentFrom!) : TEXT_SENDER_NAME;
  // In Send, as the broadcast's page has it: the address, or a text's WhatsApp number once there is one, the
  // name under it; with no number yet, the name alone.
  const fromAddress = email ? draft.sentFrom! : data.textNumber && phoneWords(data.textNumber, organisation.country);
  // A WhatsApp broadcast is called what its template is.
  const name = template ? template.name : values.title;
  const title = email ? values.subject.trim() || copy.newTitle.email : name.trim() || copy.newTitle.text;
  const whoPath = filtersPath("/staff/supporters/people", { ...data.filter.params, broadcast: String(id) });
  // To the list, to change who: what's typed is saved first, so going there loses none of it; stays while it won't save.
  const [toList] = useSave(async () => {
    if (await saveNow()) leavePage(whoPath);
    else stayChoosing();
  });
  const hasOwnWords = hasWords({ subject: values.subject, body, templateId: template?.id ?? null });
  // Before a Consent by the channel picked, what's still to come: there, but greyed and out of reach.
  const lockable = (children: ReactNode) =>
    blank ? (
      <div inert className={own.locked}>
        {children}
      </div>
    ) : (
      children
    );
  // Schedule: whether it's scheduled. Not scheduled, why: a draft that's gone, or no longer one, at the top of the
  // page, as its page takes this one's place; one changed elsewhere as a save refused for that says it; and the
  // rest under the button, as under Send for approval, with what WhatsApp said if it didn't take the new words.
  const schedule = async () => {
    setScheduleError(null);
    const result = await actions.schedule(id, version.current);
    if (!result.ok) {
      if (result.reason === "gone" || result.reason === "not-draft") tell(copy.refusals.draft.gone);
      else if (result.reason === "conflict") conflicted();
      else if (result.reason === "not-taken") setScheduleError(copy.submitFailed(result.said));
      else setScheduleError(copy.submitRefused[result.reason]);
    }
    return { ok: result.ok };
  };
  return (
    <realMapsContext.Provider value={data.realMaps}>
      {/* While a Consent's change is under way, that in place of whether it's saved; what's not a draft yet has neither. */}
      <DraftTitle title={title} saveState={calculating ? "calculating" : blank ? undefined : saveState} />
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
            channel={byChannel(draft.channel, { email: "email", text: "phone" })}
            written={hasOwnWords}
            pending={calculating}
            pick={pickConsent}
            shown={shown}
            show={show}
            texts={data.textsSend}
            className={own.consent}
          />
          {consentBroke && <FieldError announce="alert">{staffVocabulary.notDone}</FieldError>}
          {lockable(
            <>
              <div className={styles.who}>
                {who}
                <ButtonAnchor
                  variant="primary"
                  size="small"
                  fit
                  href={whoPath}
                  pending={choosing}
                  onClick={(event) => {
                    event.preventDefault();
                    choose();
                    toList();
                  }}
                >
                  {noEvents
                    ? copy.chooseEvents
                    : othersThanConsent(data.filter.params, data.choices, organisation).length > 0
                      ? mailingsCopy.mailingPages.changeWho
                      : copy.narrowDown}
                </ButtonAnchor>
              </div>
              {data.unknown.length > 0 && (
                <Strip tone="amber">{mailingsCopy.mailingPages.unknownFilter(data.unknown.join(", "))}</Strip>
              )}
              {/* With no list chosen, it's to no one yet. While who it's to is worked out, a spinner, not the count
                  from before, which would mislead. */}
              {!blank && (
                <p className={styles.count} aria-busy={calculating || undefined}>
                  {calculating ? (
                    <span className={own.counting}>
                      <IconText icon={<span className={own.spinner} aria-hidden="true" />}>{copy.counting}</IconText>
                    </span>
                  ) : eventMessage ? (
                    copy.willGetGoing(atOnce, data.offLists, draft.channel, events.length, !!rolling)
                  ) : (
                    copy.willGet(atOnce, draft.channel, !!rolling)
                  )}
                </p>
              )}
            </>,
          )}
        </Card>

        {lockable(
          <>
            <Card span={6} title={<Numbered n={2}>{copy.sections.from}</Numbered>} id="from-title">
              {email ? (
                <div className={styles.from}>
                  <div className={styles.fromFields}>
                    {/* Always the one address, where replies come back to be read: the choice is what sends from it. */}
                    <Field label={copy.fromAccount} className={own.accountChoice}>
                      <Select
                        value={values.provider}
                        onChange={(event) => {
                          change({ provider: event.target.value as Provider });
                          saveProvider();
                        }}
                      >
                        {EMAIL_PROVIDERS.map((one) => (
                          <option key={one} value={one}>
                            {mailingsCopy.mailingPages.fromOption(draft.sentFrom!, PROVIDERS[one].words.name)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    {/* The name it's from is fixed too. */}
                    <div className={styles.sender}>
                      <p className={styles.label}>{copy.fromName}</p>
                      <p className={own.fixed}>{fromName}</p>
                    </div>
                  </div>
                  {/* Once the page has checked what's chosen: that it can't send now and why, as a Gmail not
                      connected; how many more it can send today, and so how long this takes, where it has a daily
                      limit, as Gmail has; or that it has none, as Postmark has none. */}
                  {!checked ? null : !data.sender.ready ? (
                    <Strip tone="amber">{PROVIDERS[values.provider].words.unready(draft.sentFrom!)}</Strip>
                  ) : daily === null ? (
                    <Muted>{copy.provider.noLimit(PROVIDERS[values.provider].words.name)}</Muted>
                  ) : (
                    <Muted>{copy.provider.room(draft.sentFrom!, remaining!, days)}</Muted>
                  )}
                </div>
              ) : (
                <div className={own.account}>
                  {/* Our profile picture on WhatsApp: PauseAI's pause symbol, as Global's and every group's is. */}
                  <Image
                    src="/pauseai-uk/images/logos/Pause-Symbol.svg"
                    alt=""
                    width={616}
                    height={616}
                    className={own.picture}
                  />

                  <p>
                    <strong>{TEXT_SENDER_NAME}</strong>{" "}
                    <Muted>
                      {data.textNumber ? (
                        <span className={own.number}>
                          {mailingsCopy.mailingPages.fromOption(
                            phoneWords(data.textNumber, organisation.country),
                            copy.textBy,
                          )}
                        </span>
                      ) : (
                        copy.noNumber
                      )}
                    </Muted>
                  </p>
                </div>
              )}
              {/* A text: how many more people our number can text today, and so how long this takes. */}
              {!email && data.textNumber && <Muted>{copy.textRoom(remaining, days)}</Muted>}
            </Card>

            <Card
              span={6}
              title={<Numbered n={3}>{copy.sections.write}</Numbered>}
              id="write-title"
              className={own.write}
              ref={text.writeCard}
            >
              {email && (
                <Field label={copy.subject}>
                  <TextInput value={values.subject} onChange={(event) => change({ subject: event.target.value })} />
                </Field>
              )}
              {email && (
                <div className={styles.letter}>
                  <p id={label} className={styles.label}>
                    {copy.emailLabel}
                  </p>
                  {/* Made anew with what a reload kept, as it reads its words once. */}
                  <MailingEditor
                    key={restored}
                    initial={values.body as JSONContent}
                    onChange={(doc) => change({ body: doc as MailingDoc })}
                    fields={data.fields}
                    conditions={data.conditions}
                    whatsApp={false}
                    recipients={data.count}
                    labelledBy={label}
                  />
                </div>
              )}
              {!email && (
                <TemplateWriter
                  text={text}
                  draftTemplate={draft.template?.id}
                  data={data}
                  restored={restored}
                  findPlaces={findPlaces}
                  uploadPicture={uploadPicture}
                />
              )}
              {email && (
                <div>
                  <p className={styles.label}>{copy.files}</p>
                  <MailingFiles
                    files={attachments}
                    base={`/staff/supporters/broadcasts/${id}/files`}
                    onAdd={attach}
                    onRemove={detach}
                    problem={fileProblem}
                  />
                </div>
              )}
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
                words={words}
                footer={footerOf(stands.except)}
                top={{
                  place: values.header === "location" ? values.place : null,
                  picture: values.header === "image" && values.pictureId ? pictureSource(values.pictureId) : null,
                  buttons: inOrder(values.buttons),
                }}
                textVersion={
                  textVersion && {
                    condition: textVersion.condition,
                    body: textVersion.body,
                    // Testable once WhatsApp has approved its words, fixed or not.
                    words: stands.only.approved ? "chosen" : "new",
                    footer: footerOf(stands.only),
                    place: textVersion.header === "location" ? textVersion.place : null,
                    picture:
                      textVersion.header === "image" && textVersion.pictureId
                        ? pictureSource(textVersion.pictureId)
                        : null,
                    buttons: inOrder(textVersion.buttons),
                    met: text.side === "only",
                    onMet: (met) => text.openFromPreview(met ? "only" : "except"),
                  }
                }
                approval={
                  // New words go to WhatsApp from here, under how they'll look, once they're written, before a test,
                  // which can only go once WhatsApp approves them.
                  approving && (
                    <div className={own.approval}>
                      <Button
                        variant="primary"
                        fit
                        disabled={!written || approvalProblems(problems).length > 0 || !data.sends}
                        pending={text.approval.pending}
                        onClick={text.approval.submit}
                      >
                        {toSubmit === 1 ? copy.submitTemplate : copy.textVersions.submit(toSubmit)}
                      </Button>
                      {/* Why it can't go yet, under the button: fields where WhatsApp won't take them, the words
                          a template has already, and the rest. */}
                      <ProblemList problems={placed.approval.map((problem) => copy.problems[problem])} />
                      {/* Why it didn't go: sending it broke, or what the site or WhatsApp said of it. */}
                      {text.approval.error && <Alert>{text.approval.error}</Alert>}
                    </div>
                  )
                }
                subject={values.subject}
                from={fromLine}
                // As it's stored, which its test goes by: just after another is chosen, the one before, till the page
                // comes back with it saved.
                provider={draft.provider}
                needs={problems.filter((problem) => TEST_NEEDS.includes(problem))}
                said={placed.preview.map((problem) => copy.problems[problem])}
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
              <HowItGoes
                rolling={Boolean(rolling)}
                onChange={(on) =>
                  // Starting to keep adding people: a day after what its kind of broadcast counts from, which its
                  // filters always offer, with no finish, as it ends on a day: an event message's events' last.
                  on
                    ? change({
                        afterDays: 1,
                        afterWhat: firstAfter(draft),
                        endsOn: values.endsOn ?? eventsEnd,
                        finishMinutes: null,
                      })
                    : changeRolling({ afterDays: null, afterWhat: null, endsOn: null })
                }
              />
              {rolling ? (
                <RollingRows
                  afterDays={rolling.afterDays}
                  afterWhat={rolling.afterWhat}
                  lastDay={values.endsOn}
                  offered={offered}
                  events={eventNames}
                  onChange={({ lastDay: endsOn, ...changes }) =>
                    changeRolling({ ...changes, ...(endsOn !== undefined && { endsOn }) })
                  }
                />
              ) : (
                <>
                  <DueSection dueAt={values.dueAt} onChange={(dueAt) => change({ dueAt })} />
                  {/* Once it has a time: when it stops trying, which moves with it. */}
                  {values.dueAt && (
                    <DraftFinish
                      dueAt={values.dueAt}
                      finishMinutes={values.finishMinutes}
                      onChange={(finishMinutes) => change({ finishMinutes })}
                    />
                  )}
                </>
              )}
              {/* An event message with no last day goes on after its events, to those who sign up too late. */}
              {rolling && eventMessage && !values.endsOn && <Strip tone="amber">{copy.rolling.noEndForEvent}</Strip>}
              {/* A text WhatsApp hasn't approved, either version of it, due sooner than it may take to: a rolling one
                  starts as it's scheduled. */}
              {unapproved &&
                (rolling || (values.dueAt && new Date(values.dueAt).getTime() - now().getTime() < APPROVAL_MS)) && (
                  <Strip tone="amber">{copy.approvalSoon}</Strip>
                )}
            </Card>

            <Card span={6} title={<Numbered n={6}>{copy.sections.send}</Numbered>} id="send-title">
              <Facts>
                {/* A rolling one sends to more as people come, so it says how many go immediately, and who after. */}
                {!rolling && (
                  <BandFact label={mailingsCopy.mailingPages.sendFacts.what}>
                    {mailingsCopy.mailingPages.sendFacts.count(data.count, draft.channel)}
                  </BandFact>
                )}
                {rolling ? (
                  <>
                    {/* In the order they go: those past their days as it starts, then each person after. */}
                    <BandFact label={copy.rolling.atOnce}>
                      {mailingsCopy.mailingPages.sendFacts.count(atOnce, draft.channel)}
                    </BandFact>
                    <BandFact
                      label={copy.rolling.afterThat}
                      detail={
                        values.endsOn
                          ? copy.rolling.untilDay(shortDay(values.endsOn, localeOf(organisation)))
                          : copy.rolling.untilStopped
                      }
                    >
                      {rollingThen}
                    </BandFact>
                  </>
                ) : (
                  <BandFact label={mailingsCopy.mailingPages.sendFacts.when}>
                    {values.dueAt
                      ? staffWhen(values.dueAt, organisation, "short")
                      : mailingsCopy.mailingPages.sendFacts.noTime}
                  </BandFact>
                )}
                {!email && (
                  <BandFact
                    label={mailingsCopy.mailingPages.sendFacts.cost}
                    detail={textCost(atOnce, organisation).rate}
                  >
                    {textCost(atOnce, organisation).about}
                  </BandFact>
                )}
                {/* Last, as Sent from above has chosen them already. */}
                <BandFact label={mailingsCopy.mailingPages.sendFacts.from} detail={fromAddress ? fromName : undefined}>
                  {fromAddress || fromName}
                </BandFact>
                <BandFact label={mailingsCopy.mailingPages.sendFacts.via}>
                  {PROVIDERS[values.provider].words.name}
                </BandFact>
              </Facts>
              <div className={styles.send}>
                <ScheduleButton
                  label={rolling ? copy.rolling.schedule : copy.schedule(atOnce, draft.channel)}
                  disabled={problems.length > 0 || !data.sends || calculating}
                  saveNow={saveNow}
                  schedule={schedule}
                  stale={stale}
                />
                <DeleteDraft id={id} action={actions.deleteDraft} says={{}} />
              </div>
              {scheduleError && <Alert>{scheduleError}</Alert>}
              {/* Then, a bullet as they are but in the words' own colour, that new words go to WhatsApp for approval as
                  it's scheduled, the text's own or its second version's, unless they're with it already. */}
              <ProblemList
                problems={shownProblems.map((problem) => copy.problems[problem])}
                notes={toSubmit > 0 ? [copy.schedulesForApproval(toSubmit)] : []}
              />
            </Card>
          </>,
        )}
      </Grid>
    </realMapsContext.Provider>
  );
}
