"use client";

import { useEffect, useEffectEvent, useId, useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Controls";
import { Muted } from "@/components/ui/Text";
import { useSave } from "@/components/ui/useSave";
import { bodyFor, fakeRecipient, HAS_MP, hasField, isMpStanding, onlyWithMp } from "@/lib/broadcasts/broadcasts";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import { cardLink, firstLink, mapsLink, type LinkCard } from "@/lib/broadcasts/link-card";
import type { BroadcastWriterData } from "@/lib/broadcasts/pages.server";
import type { VariantParts } from "@/lib/broadcasts/template-choice";
import { inOrder, type TextButton, type TextPlace } from "@/lib/broadcasts/text-parts";
import type { VersionStanding } from "@/lib/broadcasts/version-standing";
import type { WhatsAppVariant, WrittenBroadcast } from "@/lib/broadcasts/written.server";
import { looksLikeEmail } from "@/lib/email-address";
import { conditionsIn, fieldsIn, letterFor, plainCondition, type MailingDoc } from "@/lib/mailings/doc";
import { conditionLabels } from "@/lib/mailings/fields";
import { broadcastSenderOf } from "@/lib/organisations";
import { phoneWords } from "@/lib/phone";
import { PROVIDERS, stopLineOf, type Provider } from "@/lib/providers";
import { earliestRun, sendsAt, staffClock } from "@/lib/staff-time";
import { ProblemList, TestSent } from "../mailings/DraftWriter";
import { MailingLetter } from "../mailings/MailingLetter";
import styles from "../mailings/MailingWriter.module.css";
import { partButton, partButtonWords } from "../mailings/PartBox";
import Alert from "../ui/Alert";
import NotIcon from "../ui/NotIcon";
import own from "./Broadcasts.module.css";
import TextBubble, { type TextDoc } from "./TextBubble";
import { pictureSource } from "./TextTop";
import type { BroadcastWriterActions } from "./useBroadcastDraft";
import type { TemplateWriting } from "./useTemplateWriter";

const copy = broadcastsCopy.broadcastPages;

/**
 * A version's footer in the preview: its template's, as it went to
 * WhatsApp, or for new words, the one they'd go with, `provider`'s stop line.
 */
const footerOf = (stand: VersionStanding<WhatsAppVariant>, provider: Provider): string | null =>
  (stand.approved ?? stand.waiting)?.footer ?? stopLineOf(provider);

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
  footer: string | null;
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

/** One version of a text as the preview shows it: its place, if its header's a map, or where its picture is, if it's a picture; its buttons, in WhatsApp's order; and its footer. */
const versionShown = (parts: VariantParts, stand: VersionStanding<WhatsAppVariant>, provider: Provider) => ({
  body: parts.body,
  place: parts.header === "location" ? parts.place : null,
  picture: parts.header === "image" && parts.pictureId ? pictureSource(parts.pictureId) : null,
  buttons: inOrder(parts.buttons),
  footer: footerOf(stand, provider),
});

/**
 * Sending a text's new words to WhatsApp for approval: the button, and under
 * it why they can't go yet, and why they didn't just now.
 */
function Approval({
  approval,
  toSubmit,
  disabled,
  problems,
}: {
  approval: TemplateWriting["approval"];
  toSubmit: number;
  disabled: boolean;
  problems: string[];
}) {
  return (
    <div className={own.approval}>
      <Button variant="primary" fit disabled={disabled} pending={approval.pending} onClick={approval.submit}>
        {toSubmit === 1 ? copy.submitTemplate : copy.textVersions.submit(toSubmit)}
      </Button>
      <ProblemList problems={problems} />
      {approval.error && <Alert>{approval.error}</Alert>}
    </div>
  );
}

/**
 * Each recipient's copy, as they'll get it: an email as a mail app shows
 * it, or a text as a bubble. Over it, a button for each field the words use
 * and each condition of their parts, pressed for those who have or meet it,
 * each press choosing a recipient like that. With no one like that, no
 * copy, as there's no one to fill it in for. Under it, for new words,
 * sending them for approval (Approval), as a test copy can only go once
 * WhatsApp has approved them; then a test copy.
 */
export default function BroadcastPreview({
  data,
  draft,
  body,
  text,
  subject,
  from,
  approval,
  needs,
  said,
  dueAt,
  sendTest,
  linkCard,
}: {
  data: Pick<BroadcastWriterData, "me" | "filter" | "conditions" | "sends" | "textNumber">;
  /** As it's stored, which its test goes by: just after another provider is chosen, the one before, till the page comes back with it saved. */
  draft: Pick<WrittenBroadcast, "channel" | "provider">;
  body: MailingDoc;
  /** A text's template; null for an email, which has none. */
  text: TemplateWriting | null;
  subject: string;
  from: string;
  /** Sending new words for approval, while there are any: whether they can't go yet, and why. */
  approval: { disabled: boolean; problems: string[] };
  /** What it still needs before there's something to test, which stops Send test. */
  needs: string[];
  /** What the preview says is wrong, under Send test (problemPlaces). */
  said: string[];
  dueAt: Date | null;
  /** Sends `to` a test copy for a recipient meeting `meets`; says where it went, or nothing if it didn't go. */
  sendTest: (meets: string[], to: string) => Promise<string | undefined>;
  linkCard: BroadcastWriterActions["linkCard"];
}) {
  const organisation = useOrganisation();
  const email = text === null;
  const conditional = text?.written.textVersion;
  // A text's second version, for those who meet its condition, if it has one.
  const textVersion = text &&
    conditional && {
      ...versionShown(conditional, text.stands.only, draft.provider),
      condition: conditional.condition,
      // Testable once WhatsApp has approved its words, fixed or not.
      words: text.stands.only.approved ? ("chosen" as const) : ("new" as const),
      // Whether the made-up recipient meets its condition is which of the writer's tabs is open.
      met: text.side === "only",
    };
  const testId = useId();
  const findLabel = useId();
  const [testTo, setTestTo] = useState(email ? data.me : "");
  // Each button's answer: unpressed, the made-up recipient lacks that field or condition.
  const [lacks, setLacks] = useState<Record<string, boolean>>({});
  const [sent, setSent] = useState<{ to?: string } | undefined>();
  // `broke`: sending it threw, or never arrived, which reads as the test copy not having gone.
  const [send, sending, broke] = useSave(sendTest, { done: (to) => setSent({ to }) });
  if (text?.words === "none" && !textVersion) return <p className={styles.noEmail}>{copy.chooseTemplate}</p>;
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
  const theirs = textVersion?.met
    ? textVersion
    : text && { ...versionShown(text.written, text.stands.except, draft.provider), words: text.words };
  const met = [...everyone, ...used.filter((c) => meets[c])];
  const recipient = fakeRecipient(met, draft.channel, [
    ...fieldsIn(body),
    ...(textVersion ? fieldsIn(textVersion.body) : []),
  ]);
  // Of the one made-up recipient, so "have a first name"; a part's own words where a condition has none here.
  const labels: Partial<Record<string, string>> = { ...conditionLabels(data.conditions), ...copy.previewCases };
  const toggle = (condition: string) => {
    if (condition === textVersion?.condition) text!.openFromPreview(textVersion.met ? "except" : "only");
    else setLacks({ ...lacks, [condition]: meets[condition] });
    setSent(undefined);
  };
  const canTest =
    needs.length === 0 &&
    (theirs ? theirs.words === "chosen" && data.sends && testTo.trim() : looksLikeEmail(testTo.trim()));
  const testNote = !theirs
    ? PROVIDERS[draft.provider].words.testVia(broadcastSenderOf(organisation).email)
    : !data.sends || !data.textNumber
      ? copy.testVia.textOff
      : theirs.words === "chosen"
        ? PROVIDERS[draft.provider].words.testVia(phoneWords(data.textNumber, organisation.country))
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
      {!theirs ? (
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
      {/* New words go to WhatsApp from here, under how they'll look, before a test, which can only go once WhatsApp
          approves them. */}
      {text && text.toSubmit > 0 && <Approval approval={text.approval} toSubmit={text.toSubmit} {...approval} />}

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
