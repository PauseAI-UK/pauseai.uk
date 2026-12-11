"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { TextInput } from "@/components/ui/Controls";
import { Field, FieldError, FieldGroup, Label } from "@/components/ui/Field";
import { FormStack } from "@/components/ui/Form";
import { copy, type Campaign } from "@/lib/content/pauseai-uk/email-your-mp";
import { type Mp } from "@/lib/politicians/mp-lookup";
import { type MpStatuses } from "@/lib/content/pauseai-uk/email-your-mp";
import { draftLetter, signatureAddress, type CampaignLetter } from "@/lib/campaigns/email-your-mp";
import { campaignPath } from "@/lib/content/pauseai-uk/campaigns";
import { looksLikeEmail } from "@/lib/email-address";
import { draftHash } from "@/lib/letters/changes";
import { toText } from "@/lib/letters/format";
import AttachmentChips from "./AttachmentChips";
import { saveDraft, type Draft } from "./draft.client";
import LetterEditor from "./LetterEditor";
import Required from "@/components/ui/Required";
import styles from "./LetterForm.module.css";

type Props = {
  campaign: Campaign;
  /** The version of the campaign's letter to start from. */
  letter: CampaignLetter;
  mp: Mp;
  /** What the MP has done for each campaign, kept with the draft for the page it's written on. */
  statuses: MpStatuses;
  /** The conditions the MP meets that a campaign's letter has parts for, to start the letter. */
  meets: string[];
  senderName: string;
  /** From the lookup: the first line of their address, under their name. */
  address: string;
  postcode: string;
  /** From the lookup: their email, if a link that filled the form in gave it, for the field to start with. */
  email?: string;
  /** The draft to carry on with, when coming back from the preview. */
  draft?: Draft;
};

/** The letter to one MP for one campaign: edit it, then go to the preview, which sends it. */
export default function LetterForm({
  campaign,
  letter: version,
  mp,
  statuses,
  meets,
  senderName,
  address,
  postcode,
  email: given,
  draft,
}: Props) {
  const router = useRouter();
  const letterId = useId();
  const letterTips = useId();
  const [email, setEmail] = useState(draft?.email ?? given ?? "");
  const [subject, setSubject] = useState(draft?.subject ?? version.subject);
  // The draft the form begins with, and its hash, kept with the letter as it's edited.
  const [start] = useState(() => {
    if (draft) return { letter: draft.letter, hash: draft.draftHash, version: draft.campaignLetterId };
    const letter = draftLetter(version.body, { mp, senderName, meets }, signatureAddress(address, postcode));
    return { letter, hash: draftHash(toText(letter)), version: version.id };
  });
  const [letter, setLetter] = useState(start.letter);
  const [nickname, setNickname] = useState(draft?.nickname ?? "");
  const [error, setError] = useState("");
  // Pending from the press until the preview arrives, as the push is a transition.
  const [leaving, startLeaving] = useTransition();

  function preview() {
    if (!email.trim()) return setError(copy.form.emailRequired);
    if (!looksLikeEmail(email.trim())) return setError(copy.errors.invalidEmail);
    const saved = saveDraft({
      campaign: campaign.slug,
      name: senderName,
      postcode,
      mp,
      statuses,
      meets,
      email: email.trim(),
      address,
      subject,
      letter,
      draftHash: start.hash,
      campaignLetterId: start.version,
      nickname,
    });
    if (!saved) return setError(copy.form.storageFailed);
    setError("");
    startLeaving(() => router.push(`${campaignPath(campaign)}/preview`));
  }

  return (
    // Its button is type="button", so Enter in a field never submits it.
    <FormStack noValidate>
      {/* Hidden from people; only a form-filling bot completes it. */}
      <label className={styles.honeypot} aria-hidden="true">
        Nickname
        <input
          name="nickname"
          tabIndex={-1}
          autoComplete="off"
          value={nickname}
          onChange={(e) => setNickname(e.target.value)}
        />
      </label>

      <Field label={<Required>{copy.form.emailLabel}</Required>}>
        <TextInput
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      <Field label={copy.form.subjectLabel}>
        <TextInput name="subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </Field>
      <FieldGroup>
        <Label id={letterId}>{copy.form.letterLabel}</Label>
        <ul id={letterTips} className={styles.tips}>
          {copy.form.tips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
        <LetterEditor initial={letter} onChange={setLetter} labelledBy={letterId} describedBy={letterTips} />
      </FieldGroup>

      {campaign.attachments.length > 0 && (
        <FieldGroup>
          <Label>{copy.form.attachments}</Label>
          <AttachmentChips attachments={campaign.attachments} label={copy.form.attachments} />
        </FieldGroup>
      )}

      {error && <FieldError announce="alert">{error}</FieldError>}

      <Button variant="primary" type="button" className={styles.next} onClick={preview} pending={leaving}>
        {copy.form.preview}
      </Button>
    </FormStack>
  );
}
