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
import Marked from "@/components/ui/Marked";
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
  "postmark-webhook": (organisation) => postmarkWebhookAddress(organisation),
};

/**
 * How the service stands, in words after a dot of its colour, as a job's
 * run says how it ended: green, what it named, linked to its page there,
 * where asking it with its main key worked, and that its setup on its side
 * is as the site needs it, where every part of it is; red where it didn't
 * work; amber where there's no key to ask with.
 */
function Stands({ outside, main, setup }: { outside: OutsideWithKeys; main: KeyView; setup: SetupLine[] }) {
  const words = keysCopy.outside[outside];
  const { stands } = words;
  if (main.source.from === "none") return <RunState tone="amber">{stands.none}</RunState>;
  const check = main.check!;
  if (check.works) {
    const setUp = setup.length > 0 && setup.every((line) => line.problem === null);
    return (
      <RunState tone="green">
        {stands.works.before}
        <ExternalLink href={check.link}>{check.said}</ExternalLink>
        {setUp ? words.allSet : stands.works.after}
      </RunState>
    );
  }
  const said = check.kind === "unauthorised" || check.kind === "rate-limited" ? stands[check.kind] : stands.other;
  return <RunState tone="red">{said}</RunState>;
}

/** Records in a list, as the service's settings name them: "Bounce and Delivery". */
function recordList(records: string[]): string {
  const named: Record<string, string> = keysCopy.setup.records;
  // In bold, as the service's screen names them.
  const names = records.map((record) => `**${named[record] ?? record}**`);
  const last = names.pop()!;
  return names.length > 0 ? `${names.join(", ")} ${keysCopy.setup.and} ${last}` : last;
}

/**
 * What of the service's setup on its side isn't as the site needs it: a
 * red line for each such part, with what's wrong. Nothing where every part
 * is, which the line on how it stands says, or for a service with no setup
 * to check.
 */
function Setup({ setup }: { setup: SetupLine[] }) {
  const wrong = setup.filter((line) => line.problem !== null);
  if (wrong.length === 0) return null;
  return (
    <ul className={styles.setup}>
      {wrong.map((line) => {
        const words: Record<string, string> = keysCopy.setup.lines[line.check];
        const said = words[line.problem!];
        return (
          <li key={line.check}>
            <RunState tone="red">
              <Marked words={line.problem === "records" ? `${said} ${recordList(line.records)}` : said} />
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
 * then what to do there, a step each.
 */
function KeyName({ outside, service }: { outside: OutsideWithKeys; service: KeyService }) {
  const { help } = keysCopy;
  const id = `keys-help-${service}`;
  const find = keysCopy.outside[outside].find;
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
          {help.keys[service].steps.map((step) => (
            <li key={step}>
              <Marked words={step} />
            </li>
          ))}
        </ol>
      </BubbleBox>
    </>
  );
}

/** The password in a webhook's key the site made, `made`, its "user:password". */
const passwordOf = (made: string) => made.slice(made.indexOf(":") + 1);

/**
 * A key's buttons, at the end of its row: for a webhook's key, one to copy
 * the address the webhook sends to, as its service needs it (ADDRESSES);
 * then one to paste a new key where an admin pastes it, or, for a password
 * the site made (`made`, its "user:password"), one to copy it.
 */
function KeyButtons({
  view,
  organisation,
  made,
  paste,
}: {
  view: KeyView;
  organisation: Organisation;
  made: string;
  paste: PasteKeyAction;
}) {
  const { help } = keysCopy;
  const address = ADDRESSES[view.service]?.(organisation, made);
  return (
    <span className={styles.buttons}>
      {address && (
        <CopyButton
          text={address}
          label={help.copyAddress}
          copied={help.copied}
          failed={help.failed}
          close={help.close}
        />
      )}
      {comesOf(view.service) === "pasted" ? (
        <PasteKey service={view.service} replacing={view.source.from !== "none"} paste={paste} />
      ) : (
        <CopyButton
          text={passwordOf(made)}
          label={help.copyPassword}
          copied={help.copied}
          failed={help.failed}
          close={help.close}
          variant="primary"
        />
      )}
    </span>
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
 * paste a new one where an admin pastes it, or, for a password the site
 * made, to copy it, to give the service; and for a webhook's key, beside
 * it, a button to copy the address the webhook sends to.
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
        <Stands outside={outside} main={views[0]} setup={setup} />
      </p>
      <Setup setup={setup} />
      <UsedBy outside={outside} />
      <Rows>
        {views.map((view) => (
          <Row
            key={view.service}
            second={<Source view={view} organisation={organisation} />}
            end={
              <KeyButtons
                view={view}
                organisation={organisation}
                made={made.find((each) => each.service === view.service)?.key ?? ""}
                paste={paste}
              />
            }
          >
            <KeyName outside={outside} service={view.service} />
          </Row>
        ))}
      </Rows>
    </Card>
  );
}
