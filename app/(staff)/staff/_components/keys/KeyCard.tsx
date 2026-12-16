import { importPath } from "@/lib/import-runs";
import {
  comesOf,
  jobOfOutside,
  KEYS_FOUND_AT,
  lumaWebhookAddress,
  postmarkWebhookAddress,
  variableOf,
  type KeyService,
  type OutsideWithKeys,
} from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import { BubbleBox } from "@/components/ui/Bubble";
import type { KeyCardData, KeyView, SetupLine } from "@/lib/keys/checks.server";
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
 * The address a webhook's key goes with, which the admin gives the service
 * with it, for each key: Luma's, the organisation's address it sends to;
 * Postmark's, the same with the user and password the site made, `made`,
 * in it; none for a key that isn't a webhook's.
 */
const ADDRESSES: { [Service in KeyService]: ((organisation: Organisation, made: string) => string) | null } = {
  luma: null,
  "luma-webhook": (organisation) => lumaWebhookAddress(organisation),
  postmark: null,
  "postmark-webhook": (organisation, made) => postmarkWebhookAddress(organisation, made),
};

/**
 * How the service stands, in words after a dot of its colour, as a job's
 * run says how it ended: green, what it named, linked to its page there,
 * where asking it with its main key worked; red where it didn't; amber
 * where there's no key to ask with.
 */
function Stands({ outside, main }: { outside: OutsideWithKeys; main: KeyView }) {
  const { stands } = keysCopy.outside[outside];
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

/** Records in a list, as the service's settings name them: "Bounce and Delivery". */
function recordList(records: string[]): string {
  const named: Record<string, string> = keysCopy.setup.records;
  const names = records.map((record) => named[record] ?? record);
  const last = names.pop()!;
  return names.length > 0 ? `${names.join(", ")} ${keysCopy.setup.and} ${last}` : last;
}

/** How each part of the service's setup on its side stands, a line each: green as the site needs it, else red, with what's wrong. */
function Setup({ setup }: { setup: SetupLine[] }) {
  if (setup.length === 0) return null;
  return (
    <ul className={styles.setup}>
      {setup.map((line) => {
        const words: Record<string, string> = keysCopy.setup.lines[line.check];
        const said = words[line.problem ?? "ok"];
        return (
          <li key={line.check}>
            <RunState tone={line.problem ? "red" : "green"}>
              {line.problem === "records" ? `${said} ${recordList(line.records)}` : said}
            </RunState>
          </li>
        );
      })}
    </ul>
  );
}

/** Where a key comes from, under its name. */
function Source({ view, organisation }: { view: KeyView; organisation: Organisation }) {
  const { source } = view;
  if (source.from === "pasted") {
    const words = keysCopy.source[comesOf(view.service)];
    return <StaffSentence words={(who) => words(who, staffTime(source.at, organisation))} email={source.by} />;
  }
  if (source.from === "environment") return keysCopy.source.environment(variableOf(view.service));
  return keysCopy.source.none;
}

/**
 * A key's name, with an "i" beside it that opens how to get it: where to go
 * on its service, linked to the list to choose the organisation's from;
 * then what to do there, with the address a webhook sends to, to copy.
 */
function KeyName({
  outside,
  service,
  organisation,
  made,
}: {
  outside: OutsideWithKeys;
  service: KeyService;
  organisation: Organisation;
  made: string;
}) {
  const { help } = keysCopy;
  const id = `keys-help-${service}`;
  const find = keysCopy.outside[outside].find;
  const address = ADDRESSES[service]?.(organisation, made);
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
            {find.before}
            <ExternalLink href={KEYS_FOUND_AT[outside]}>{find.link}</ExternalLink>
            {find.after}
          </li>
          <li>
            {help.keys[service].step}
            {address && (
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

/** What the site uses the service's keys for, around a link to the job that uses them, where one does. */
function UsedBy({ outside }: { outside: OutsideWithKeys }) {
  const usedBy = keysCopy.outside[outside].usedBy;
  const job = jobOfOutside(outside);
  return (
    <p className={styles.usedBy}>
      {usedBy.before}
      {job && <StaffLink href={importPath(job)}>{usedBy.job}</StaffLink>}
      {usedBy.after}
    </p>
  );
}

/**
 * An outside service's card on the Keys page: its mark and name, what the
 * site uses its keys for, how it stands by its first key, which the
 * service can be asked about, and how its setup on its side stands; then a
 * row for each of its keys, saying where it comes from, with a button to
 * paste a new one where an admin pastes it.
 */
export default function KeyCard({
  card: { outside, views, setup, made },
  organisation,
  paste,
}: {
  card: KeyCardData;
  organisation: Organisation;
  paste: PasteKeyAction;
}) {
  return (
    <Card
      span={3}
      id={`keys-${outside}`}
      title={
        <span className={styles.title}>
          <ImportIcon source={outside} />
          {keysCopy.outside[outside].name}
        </span>
      }
    >
      <p className={styles.status}>
        <Stands outside={outside} main={views[0]} />
      </p>
      <Setup setup={setup} />
      <UsedBy outside={outside} />
      <Rows>
        {views.map((view) => (
          <Row
            key={view.service}
            second={<Source view={view} organisation={organisation} />}
            end={
              comesOf(view.service) === "pasted" && (
                <PasteKey service={view.service} replacing={view.source.from !== "none"} paste={paste} />
              )
            }
          >
            <KeyName
              outside={outside}
              service={view.service}
              organisation={organisation}
              made={made.find((each) => each.service === view.service)?.key ?? ""}
            />
          </Row>
        ))}
      </Rows>
    </Card>
  );
}
