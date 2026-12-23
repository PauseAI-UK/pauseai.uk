"use client";

import Image from "next/image";
import { useOrganisation } from "@/components/layout/Organisation";
import { Select } from "@/components/ui/Controls";
import { Field } from "@/components/ui/Field";
import { Muted } from "@/components/ui/Text";
import { TEXT_SENDER_NAME } from "@/lib/broadcasts/broadcasts";
import { broadcastsCopy } from "@/lib/broadcasts/copy";
import type { BroadcastWriterData } from "@/lib/broadcasts/pages.server";
import { phoneWords } from "@/lib/phone";
import { PROVIDERS, providersOn, type Provider } from "@/lib/providers";
import { mailingsCopy } from "../mailings/copy";
import styles from "../mailings/MailingWriter.module.css";
import Strip from "../ui/Strip";
import own from "./Broadcasts.module.css";

const copy = broadcastsCopy.broadcastPages;

/** What can send an email, in the order they're offered. */
const EMAIL_PROVIDERS = providersOn("email");

/** Who an email appears from, always the organisation, and what sends it, to choose. */
export function EmailFrom({
  address,
  name,
  provider,
  sender,
  days,
  onChange,
}: {
  address: string;
  name: string;
  provider: Provider;
  /** How what sends it stands; none while another was just chosen, till the page has checked that one. */
  sender: BroadcastWriterData["sender"] | null;
  /** How many days this takes, at its daily limit. */
  days: number;
  onChange: (provider: Provider) => void;
}) {
  return (
    <div className={styles.from}>
      <div className={styles.fromFields}>
        {/* Always the one address, where replies come back to be read: the choice is what sends from it. */}
        <Field label={copy.fromAccount} className={own.accountChoice}>
          <Select value={provider} onChange={(event) => onChange(event.target.value as Provider)}>
            {EMAIL_PROVIDERS.map((one) => (
              <option key={one} value={one}>
                {mailingsCopy.mailingPages.fromOption(address, PROVIDERS[one].words.name)}
              </option>
            ))}
          </Select>
        </Field>
        {/* The name it's from is fixed too. */}
        <div className={styles.sender}>
          <p className={styles.label}>{copy.fromName}</p>
          <p className={own.fixed}>{name}</p>
        </div>
      </div>
      {/* Once the page has checked what's chosen: that it can't send now and why, as a Gmail not
          connected; how many more it can send today, and so how long this takes, where it has a daily
          limit, as Gmail has; or that it has none, as Postmark has none. */}
      {sender === null ? null : !sender.ready ? (
        <Strip tone="amber">{PROVIDERS[provider].words.unready(address)}</Strip>
      ) : sender.daily === null ? (
        <Muted>{copy.provider.noLimit(PROVIDERS[provider].words.name)}</Muted>
      ) : (
        <Muted>{copy.provider.room(address, sender.remaining!, days)}</Muted>
      )}
    </div>
  );
}

/** Who a text appears from: our WhatsApp number, once there is one, and how many more people it can text today. */
export function TextFrom({
  number,
  remaining,
  days,
}: {
  number: BroadcastWriterData["textNumber"];
  /** None at the top tier, which has no limit. */
  remaining: number | null;
  days: number;
}) {
  const organisation = useOrganisation();
  return (
    <>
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
            {number ? (
              <span className={own.number}>
                {mailingsCopy.mailingPages.fromOption(phoneWords(number, organisation.country), copy.textBy)}
              </span>
            ) : (
              copy.noNumber
            )}
          </Muted>
        </p>
      </div>
      {number && <Muted>{copy.textRoom(remaining, days)}</Muted>}
    </>
  );
}
