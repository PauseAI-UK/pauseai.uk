"use client";

import { useOrganisation } from "@/components/layout/Organisation";
import { useState } from "react";
import { Select } from "@/components/ui/Controls";
import { Field } from "@/components/ui/Field";
import LinkButton from "@/components/ui/LinkButton";
import { staffMemberText } from "@/lib/staff-member";
import { StaffSentence } from "../ui/StaffMember";
import { Muted } from "@/components/ui/Text";
import type { CampaignVersion } from "@/lib/campaigns/campaigns.server";
import { CAMPAIGN_MP } from "@/lib/campaigns/email-your-mp";
import { politicianLabels } from "@/lib/politicians/letter-fields";
import { staffDate } from "@/lib/staff-time";
import MailEmail from "../mailings/MailEmail";
import { MailingLetter } from "../mailings/MailingLetter";
import styles from "./CampaignLetter.module.css";
import { mailingsCopy } from "../mailings/copy";
import { campaignsCopy } from "./copy";

const copy = campaignsCopy.campaigns;

/**
 * "The letter" of a campaign's page: what people were given, the latest
 * version, with its subject and its text, its fields as chips and its
 * parts only for some MPs boxed, by `conditions`' labels. Under it, a
 * quiet line of when it was published, by whom, and how many letters
 * started from it; and if there's been more than one, "Earlier versions",
 * which opens the list to choose another. With none, that staff haven't
 * published one yet, for a campaign whose letter is theirs to write, or
 * else that its text is lost.
 */
export default function CampaignLetter({
  versions,
  conditions = {},
  unpublished,
  staffWrite = false,
}: {
  versions: CampaignVersion[];
  conditions?: Record<string, string>;
  /** A draft with changes that aren't published, said under the version's line. */
  unpublished?: { updatedAt: Date; updatedBy: string | null };
  /** Whether its letter is staff's to write: one in the code, or one they made. */
  staffWrite?: boolean;
}) {
  const organisation = useOrganisation();
  const [key, setKey] = useState(versions[0]?.key ?? "");
  const [choosing, setChoosing] = useState(false);
  const version = versions.find((one) => one.key === key);
  // As a choice in the list, which can only be words.
  const line = (one: CampaignVersion) =>
    one.body
      ? copy.versionLine(one.from && staffDate(one.from, organisation), one.by && staffMemberText(one.by), one.letters)
      : copy.beforeVersions(one.letters);
  // Under the letter, naming whoever published it as staff pages do.
  const shown = (one: CampaignVersion) =>
    one.body && one.by ? (
      <StaffSentence
        words={(who) => copy.versionLine(one.from && staffDate(one.from, organisation), who, one.letters)}
        email={one.by}
      />
    ) : (
      line(one)
    );
  return (
    <div className={styles.letter}>
      {version?.body ? (
        <MailEmail
          from={<Muted>{copy.fromEach}</Muted>}
          to={<Muted>{mailingsCopy.mailingPages.toEach}</Muted>}
          subject={version.subject}
        >
          <MailingLetter
            doc={version.body}
            fields={{ ...politicianLabels(CAMPAIGN_MP), ...copy.fields }}
            conditions={conditions}
          />
        </MailEmail>
      ) : (
        <p>
          <Muted>{version ? copy.ownDrafts : staffWrite ? copy.notPublished : copy.noText}</Muted>
        </p>
      )}
      {choosing ? (
        <Field label={copy.version}>
          <Select value={key} onChange={(event) => setKey(event.target.value)}>
            {versions.map((one) => (
              <option key={one.key} value={one.key}>
                {line(one)}
              </option>
            ))}
          </Select>
        </Field>
      ) : (
        version && (
          <p className={styles.versionLine}>
            <Muted>{shown(version)}</Muted>
            {versions.length > 1 && (
              <>
                <Muted> · </Muted>
                <LinkButton onClick={() => setChoosing(true)}>{copy.earlierVersions(versions.length - 1)}</LinkButton>
              </>
            )}
          </p>
        )
      )}
      {unpublished && (
        <p className={styles.versionLine}>
          <Muted>
            {unpublished.updatedBy ? (
              <StaffSentence
                words={(who) => copy.unpublished(staffDate(unpublished.updatedAt, organisation), who)}
                email={unpublished.updatedBy}
              />
            ) : (
              copy.unpublished(staffDate(unpublished.updatedAt, organisation), null)
            )}
          </Muted>
        </p>
      )}
    </div>
  );
}
