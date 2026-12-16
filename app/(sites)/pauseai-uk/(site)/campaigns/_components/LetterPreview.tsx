"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Controls";
import { FieldError } from "@/components/ui/Field";
import { postJson } from "@/lib/ask-server";
import { copy, type Campaign } from "@/lib/content/pauseai-uk/email-your-mp";
import { spamCheckCopy } from "@/lib/content/spam-check";
import type { LetterSubmitted } from "@/lib/campaigns/email-your-mp";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { toHtml } from "@/lib/letters/format";
import { offersSecondSend } from "@/lib/campaigns/second-send";
import AttachmentChips from "./AttachmentChips";
import SecondSendChoice from "./SecondSendChoice";
import { markSent, readDraft, SENT_LATER, type Draft } from "./draft.client";
import Turnstile from "@/components/ui/Turnstile";
import { Column } from "./FormParts";
import styles from "./LetterPreview.module.css";

type Props = {
  campaign: Campaign;
  turnstileSiteKey?: string;
};

/** Why a letter was refused, in words. */
const REFUSED: Record<Extract<LetterSubmitted, { ok: false }>["reason"], string> = {
  ...spamCheckCopy.refused,
  "missing-fields": copy.errors.missingFields,
  "check-name": copy.errors.checkName,
  "invalid-email": copy.errors.invalidEmail,
  "our-address": copy.errors.ourAddress,
  "unknown-campaign": copy.errors.unknownCampaign,
  "no-recipient": copy.errors.noRecipient,
  "test-mp-only": copy.errors.testMpOnly,
  "already-sent": copy.errors.alreadySent,
  failed: copy.errors.failed,
};

/**
 * Tells Google Tag Manager a letter was sent; its trigger fires the Ads
 * conversion.
 */
function countConversion() {
  const w = window as typeof window & { dataLayer?: unknown[] };
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ event: "mp_email_sent" });
}

/**
 * The letter from the form, exactly as the MP will get it, name, address and
 * all, with the anti-spam check and the button that sends it.
 */
export default function LetterPreview({ campaign, turnstileSiteKey }: Props) {
  const campaignSlug = campaign.slug;
  const router = useRouter();
  // undefined until it's been read from sessionStorage, null if there's none.
  const [draft, setDraft] = useState<Draft | null>();
  const [consent, setConsent] = useState(false);
  // Sending twice is picked to start with, where the campaign offers it.
  const [twice, setTwice] = useState(true);
  // Whether the second send is offered, by the browser's clock, as the page loads; the server decides again.
  const [offered] = useState(() => offersSecondSend(campaign.secondSendAt, new Date()));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [turnstileToken, setTurnstileToken] = useState("");
  // Bumped after each failed attempt to remount Turnstile: its tokens are single use.
  const [turnstileRound, setTurnstileRound] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- once, on load, from sessionStorage, which the server render couldn't read
    setDraft(readDraft(campaignSlug));
  }, [campaignSlug]);

  const formPath = `${campaignPath(campaign)}#email-your-mp`;
  if (draft === undefined) return null;
  if (draft === null) {
    return (
      <Column>
        <p>{copy.preview.none}</p>
        <p>
          <Link href={formPath}>{copy.preview.backToForm}</Link>
        </p>
      </Column>
    );
  }
  const letter = draft;

  async function send() {
    setSending(true);
    setError("");
    let sent = false;
    try {
      const result = await postJson<LetterSubmitted>("/api/email-your-mp/letters", {
        campaign: campaign.slug,
        name: letter.name,
        postcode: letter.postcode,
        address: letter.address,
        email: letter.email,
        subject: letter.subject,
        letter: letter.letter,
        draftHash: letter.draftHash,
        campaignLetterId: letter.campaignLetterId,
        consent,
        secondSend: offered && twice,
        nickname: letter.nickname,
        turnstileToken,
      });
      if (result.ok) {
        sent = true;
        countConversion();
        markSent({
          campaign: campaign.slug,
          mpName: letter.mp.name,
          ...(result.writerKey && { writerKey: result.writerKey }),
          ...(result.queued && { queued: SENT_LATER[result.queued] }),
        });
        // Next's own navigation, not a page load, so GTM's request for the
        // conversion isn't cut off.
        router.push(`${campaignPath(campaign)}/sent`);
      } else {
        setError(REFUSED[result.reason]);
      }
    } catch {
      setError(copy.preview.networkError);
    } finally {
      // Still pending while the next page loads.
      if (!sent) {
        setSending(false);
        setTurnstileToken("");
        setTurnstileRound((round) => round + 1);
      }
    }
  }

  // The same HTML the server sends, from the same draft: text is escaped.
  const html = toHtml(letter.letter);

  return (
    <div className={styles.previewPage}>
      <article className={styles.preview}>
        <dl className={styles.envelope}>
          <dt>{copy.preview.to}</dt>
          <dd>{letter.mp.name}</dd>
          <dt>{copy.form.subjectLabel}</dt>
          <dd>{letter.subject}</dd>
        </dl>
        <div className={styles.previewBody} dangerouslySetInnerHTML={{ __html: html }} />
        {campaign.attachments.length > 0 && (
          <AttachmentChips attachments={campaign.attachments} label={copy.form.attachments} ruled />
        )}
      </article>

      {offered && <SecondSendChoice at={campaign.secondSendAt!} twice={twice} onChange={setTwice} />}

      <p className={styles.small}>{copy.preview.replyNotice}</p>

      <Checkbox name="consent" checked={consent} onChange={setConsent}>
        {copy.preview.consent}
      </Checkbox>

      {turnstileSiteKey && (
        <div className={styles.turnstile}>
          <Turnstile key={turnstileRound} siteKey={turnstileSiteKey} onToken={setTurnstileToken} />
        </div>
      )}

      {error && <FieldError announce="alert">{error}</FieldError>}

      <div className={styles.actions}>
        <ButtonLink variant="ghost" href={`${campaignPath(campaign)}/write`}>
          {copy.preview.edit}
        </ButtonLink>
        <Button
          variant="primary"
          type="button"
          onClick={() => void send()}
          disabled={Boolean(turnstileSiteKey) && !turnstileToken}
          pending={sending}
        >
          {copy.preview.send}
        </Button>
      </div>
    </div>
  );
}
