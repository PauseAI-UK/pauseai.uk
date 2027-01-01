import type { ReactNode } from "react";
import { importPath } from "@/lib/import-runs";
import {
  comesOf,
  jobOfOutside,
  KEYS_FOUND_AT,
  postmarkWebhookAddress,
  variableOf,
  type KeyComes,
  type KeyService,
  type OutsideWithKeys,
} from "@/lib/keys/keys";
import type { Organisation } from "@/lib/organisations";
import { BubbleBox } from "@/components/ui/Bubble";
import Marked from "@/components/ui/Marked";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import type { KeyCardData, KeyView, SetupLine } from "@/lib/keys/checks.server";
import { staffTime } from "@/lib/staff-time";
import ImportIcon from "../jobs/ImportIcon";
import { RunState } from "../jobs/RunBox";
import CopyButton from "../ui/CopyButton";
import ExternalLink from "../ui/ExternalLink";
import HelpButton from "@/components/ui/HelpButton";
import { Card } from "../ui/Grid";
import { Refusal, ResultForm } from "../ui/ResultForm";
import Rows, { Row } from "../ui/Rows";
import StaffLink from "../ui/StaffLink";
import { StaffSentence } from "../ui/StaffMember";
import { keysCopy } from "./copy";
import styles from "./Keys.module.css";
import PasteKey, { type PasteKeyAction } from "./PasteKey";

/**
 * The address a webhook's key goes with, which the admin gives the service
 * with it, for each key: Postmark's, the organisation's address it sends
 * to; none for a key that isn't a webhook's, or for Luma's, whose webhook
 * the site sets up itself.
 */
const ADDRESSES: { [Service in KeyService]: ((organisation: Organisation) => string) | null } = {
  luma: null,
  "luma-webhook": null,
  postmark: null,
  "postmark-webhook": (organisation) => postmarkWebhookAddress(organisation),
  whatsapp: null,
  "whatsapp-account": null,
};

/** The action that sets up a key its service gives. */
export type SetUpKeyAction = (form: FormData) => Promise<FormResult<never>>;

/**
 * How the service stands, in words after a dot of its colour, as a job's
 * run says how it ended: green, what it named, linked to its page there,
 * where asking it with its main key worked, and that its setup on its side
 * is as the site needs it, where every part of it is; red where it didn't
 * work; amber where a key staff paste in is missing, as the service can't
 * be asked without each.
 */
function Stands({ outside, views, setup }: { outside: OutsideWithKeys; views: KeyView[]; setup: SetupLine[] }) {
  const { stands } = keysCopy.outside[outside];
  const missing = views.some((view) => comesOf(view.service) === "pasted" && view.source.from === "none");
  if (missing) return <RunState tone="amber">{stands.none}</RunState>;
  const main = views[0];
  const check = main.check!;
  if (check.works) {
    const setUp = setup.length > 0 && setup.every((line) => line.problem === null);
    return (
      <RunState tone="green">
        <Marked
          words={setUp ? stands.allSet : stands.works}
          parts={{ named: () => <ExternalLink href={check.link}>{check.said}</ExternalLink> }}
        />
      </RunState>
    );
  }
  const said =
    check.kind === "unauthorised" || check.kind === "rate-limited" || check.kind === "unreadable"
      ? stands[check.kind]
      : stands.other;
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
 * on its service for this key, linked to the list to choose the organisation's from;
 * then what to do there, a step each.
 */
function KeyName({ service }: { service: KeyService }) {
  const { help } = keysCopy;
  const id = `keys-help-${service}`;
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
            <Marked
              words={help.keys[service].find}
              parts={{ list: (words) => <ExternalLink href={KEYS_FOUND_AT[service]}>{words}</ExternalLink> }}
            />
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

/** What a key's own button is drawn from: the key, the password the site made for it (`made`, its "user:password"), its service's setup, and the page's actions. */
type KeyButtonProps = {
  view: KeyView;
  made: string;
  setup: SetupLine[];
  paste: PasteKeyAction;
  setUp: SetUpKeyAction;
};

/**
 * The button for a key itself, by how it comes to be (KeyComes): for one
 * an admin pastes, to paste a new one; for a password the site made, to
 * copy it; for one its service gives, to have the site set it up, where a
 * part of the service's setup says that would put it right (`setUp` on its
 * line), else none.
 */
const KEY_BUTTON: Record<KeyComes, (props: KeyButtonProps) => ReactNode> = {
  pasted: ({ view, paste }) => (
    <PasteKey service={view.service} replacing={view.source.from !== "none"} paste={paste} />
  ),
  made: ({ made }) => (
    <CopyButton
      text={passwordOf(made)}
      label={keysCopy.help.copyPassword}
      copied={keysCopy.help.copied}
      failed={keysCopy.help.failed}
      close={keysCopy.help.close}
      variant="primary"
    />
  ),
  given: ({ view, setup, setUp }) =>
    setup.some((line) => line.setUp === view.service) && (
      <ResultForm action={setUp} says={{}}>
        <input type="hidden" name="service" value={view.service} />
        <SubmitButton variant="primary" size="small">
          {keysCopy.help.setUp}
        </SubmitButton>
        <Refusal />
      </ResultForm>
    ),
};

/**
 * A key's buttons, at the end of its row: for a webhook's key the admin
 * gives its service, one to copy the address the webhook sends to
 * (ADDRESSES); then the key's own (KEY_BUTTON).
 */
function KeyButtons({ organisation, ...button }: KeyButtonProps & { organisation: Organisation }) {
  const { help } = keysCopy;
  const address = ADDRESSES[button.view.service]?.(organisation);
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
      {KEY_BUTTON[comesOf(button.view.service)](button)}
    </span>
  );
}

/** What the site uses the service's keys for, with a link to the job that uses them, where one does. */
function UsedBy({ outside }: { outside: OutsideWithKeys }) {
  const job = jobOfOutside(outside);
  return (
    <p className={styles.usedBy}>
      <Marked
        words={keysCopy.outside[outside].usedBy}
        parts={job ? { job: (words) => <StaffLink href={importPath(job)}>{words}</StaffLink> } : {}}
      />
    </p>
  );
}

/**
 * An outside service's card on the Keys page: its mark and name, what the
 * site uses its keys for, how it stands by its first key, which the
 * service can be asked about, and how its setup on its side stands; then a
 * row for each of its keys, saying where it comes from, with a button to
 * paste a new one where an admin pastes it, for a password the site made,
 * to copy it, to give the service, or, for a key the service gives, to
 * have the site set it up where it isn't; and for a webhook's key the
 * admin gives the service, beside it, a button to copy the address the
 * webhook sends to.
 */
export default function KeyCard({
  card: { outside, views, setup, made },
  organisation,
  paste,
  setUp,
}: {
  card: KeyCardData;
  organisation: Organisation;
  paste: PasteKeyAction;
  setUp: SetUpKeyAction;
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
        <Stands outside={outside} views={views} setup={setup} />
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
                setup={setup}
                paste={paste}
                setUp={setUp}
              />
            }
          >
            <KeyName service={view.service} />
          </Row>
        ))}
      </Rows>
    </Card>
  );
}
