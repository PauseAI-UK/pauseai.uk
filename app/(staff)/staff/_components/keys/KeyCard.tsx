import { importPath } from "@/lib/import-runs";
import { jobOfOutside, lumaWebhookAddress, variableOf, type OutsideService } from "@/lib/keys/keys";
import { lumaManagePage, type Organisation } from "@/lib/organisations";
import { BubbleBox } from "@/components/ui/Bubble";
import type { KeyView } from "@/lib/keys/checks.server";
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

/** The id of the bubble of how to get Luma's keys, which the "i" beside its name opens. */
const HELP = "keys-help-luma";

/**
 * How to get Luma's keys, in the bubble the "i" beside its name opens, drawn
 * in the card's body rather than its heading: the calendar's manage page on
 * Luma, linked, then where each key is made there, with the address its
 * webhook sends to, to copy.
 */
function Help({ organisation }: { organisation: Organisation }) {
  const help = keysCopy.help.luma;
  const address = lumaWebhookAddress();
  return (
    <BubbleBox id={HELP} className={styles.helpBubble}>
      <ol className={styles.steps}>
        <li>
          {help.open.before}
          <ExternalLink href={lumaManagePage(organisation)}>{help.open.link}</ExternalLink>
          {help.open.after}
        </li>
        <li>{help.apiKey}</li>
        <li>
          {help.webhook}
          <span className={styles.address}>
            <code>{address}</code>
            <CopyButton text={address} label={help.copy} copied={help.copied} close={help.close} />
          </span>
        </li>
      </ol>
    </BubbleBox>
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
          <HelpButton bubble={HELP} name={keysCopy.help.luma.name}>
            i
          </HelpButton>
        </span>
      }
    >
      <Help organisation={organisation} />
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
            {keysCopy.keys[view.service]}
          </Row>
        ))}
      </Rows>
    </Card>
  );
}
