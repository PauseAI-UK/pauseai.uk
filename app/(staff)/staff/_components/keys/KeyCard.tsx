import { importPath } from "@/lib/import-runs";
import {
  jobOfOutside,
  LUMA_CALENDARS,
  lumaWebhookAddress,
  variableOf,
  type KeyService,
  type OutsideService,
} from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import { BubbleBox } from "@/components/ui/Bubble";
import type { KeyCheck, KeyView } from "@/lib/keys/checks.server";
import { staffTime } from "@/lib/staff-time";
import ImportIcon from "../jobs/ImportIcon";
import { RunState } from "../jobs/RunBox";
import CopyButton from "../ui/CopyButton";
import ExternalLink from "../ui/ExternalLink";
import HelpButton from "../ui/HelpButton";
import { Card } from "../ui/Grid";
import Rows, { Row } from "../ui/Rows";
import StaffLink from "../ui/StaffLink";
import { StaffSentence } from "../ui/StaffMember";
import { keysCopy } from "./copy";
import styles from "./Keys.module.css";
import PasteKey, { type PasteKeyAction } from "./PasteKey";

/**
 * How the service stands, in words after a dot of its colour, as a job's
 * run says how it ended: green, what it named, linked to its page there,
 * where asking it with its main key worked; red where it didn't; amber
 * where there's no key to ask with.
 */
function Stands({ main }: { main: KeyView }) {
  const { stands } = keysCopy;
  if (main.source.from === "none") return <RunState tone="amber">{stands.none}</RunState>;
  const check = main.check!;
  if (check.works) {
    return (
      <RunState tone="green">
        {stands.works.before}
        <ExternalLink href={check.link}>{check.said}</ExternalLink>
        {stands.works.after}
      </RunState>
    );
  }
  const said = check.kind === "unauthorised" || check.kind === "rate-limited" ? stands[check.kind] : stands.other;
  return <RunState tone="red">{said}</RunState>;
}

/** Where a key comes from, under its name. */
function Source({ view, organisation }: { view: KeyView; organisation: Organisation }) {
  const { source } = view;
  if (source.from === "pasted") {
    return (
      <StaffSentence
        words={(who) => keysCopy.source.pasted(who, staffTime(source.at, organisation))}
        email={source.by}
      />
    );
  }
  if (source.from === "environment") return keysCopy.source.environment(variableOf(view.service));
  return keysCopy.source.none;
}

/**
 * A key's name, with an "i" beside it that opens how to get it: where to go
 * on Luma, linked to the calendar's manage page where `check`, its first
 * key's, says which calendar it is, else to the calendars Luma lists; then
 * what to do there, with the address a webhook sends to, to copy.
 */
function KeyName({ service, check }: { service: KeyService; check?: KeyCheck }) {
  const { help } = keysCopy;
  const id = `keys-help-${service}`;
  const open = check?.works ? { ...help.open, href: check.manage } : { ...help.find, href: LUMA_CALENDARS };
  const address = lumaWebhookAddress();
  return (
    <>
      <span className={styles.keyName}>
        {keysCopy.keys[service]}
        <HelpButton bubble={id} name={help.keys[service].name}>
          i
        </HelpButton>
      </span>
      <BubbleBox id={id} className={styles.helpBubble}>
        <ol className={styles.steps}>
          <li>
            {open.before}
            <ExternalLink href={open.href}>{open.link}</ExternalLink>
            {open.after}
          </li>
          <li>
            {help.keys[service].step}
            {service === "luma-webhook" && (
              <span className={styles.address}>
                <code>{address}</code>
                <CopyButton text={address} label={help.copy} copied={help.copied} close={help.close} />
              </span>
            )}
          </li>
        </ol>
      </BubbleBox>
    </>
  );
}

/**
 * An outside service's card on the Keys page: its mark and name, what the
 * site uses its keys for, with a link to the job that does, how it
 * stands by its first key, which the service can be asked about, and a row
 * for each of its keys, saying where it comes from, with a button to paste
 * a new one.
 */
export default function KeyCard({
  outside,
  views,
  organisation,
  paste,
}: {
  outside: OutsideService;
  views: KeyView[];
  organisation: Organisation;
  paste: PasteKeyAction;
}) {
  const usedBy = keysCopy.usedBy[outside];
  return (
    <Card
      span={3}
      id={`keys-${outside}`}
      title={
        <span className={styles.title}>
          <ImportIcon source={outside} />
          {keysCopy.outside[outside]}
        </span>
      }
    >
      <p className={styles.status}>
        <Stands main={views[0]} />
      </p>
      <p className={styles.usedBy}>
        {usedBy.before}
        <StaffLink href={importPath(jobOfOutside(outside))}>{usedBy.job}</StaffLink>
        {usedBy.after}
      </p>
      <Rows>
        {views.map((view) => (
          <Row
            key={view.service}
            second={<Source view={view} organisation={organisation} />}
            end={<PasteKey service={view.service} replacing={view.source.from !== "none"} paste={paste} />}
          >
            <KeyName service={view.service} check={views[0].check} />
          </Row>
        ))}
      </Rows>
    </Card>
  );
}
