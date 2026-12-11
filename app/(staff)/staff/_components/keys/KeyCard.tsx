import { importPath } from "@/lib/import-runs";
import { jobOfOutside, variableOf, type KeyService, type OutsideService } from "@/lib/organisation-keys";
import type { Organisation } from "@/lib/organisations";
import type { KeyCheck } from "@/lib/server/key-checks.server";
import type { KeySource } from "@/lib/server/organisation-keys.server";
import { staffTime } from "@/lib/staff-time";
import ImportIcon from "../jobs/ImportIcon";
import { RunState } from "../jobs/RunBox";
import ExternalLink from "../ui/ExternalLink";
import { Card } from "../ui/Grid";
import Rows, { Row } from "../ui/Rows";
import StaffLink from "../ui/StaffLink";
import { StaffSentence } from "../ui/StaffMember";
import { keysCopy } from "./copy";
import styles from "./Keys.module.css";
import PasteKey, { type PasteKeyAction } from "./PasteKey";

/** What the Keys page shows of one key: where it comes from, and what asking the service with it came to. */
export type KeyView = { service: KeyService; source: KeySource; check?: KeyCheck };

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
            {keysCopy.keys[view.service]}
          </Row>
        ))}
      </Rows>
    </Card>
  );
}
