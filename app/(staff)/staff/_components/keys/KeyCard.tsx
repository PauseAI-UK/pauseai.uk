import { variableOf, type KeyService, type OutsideService } from "@/lib/organisation-keys";
import type { Organisation } from "@/lib/organisations";
import type { KeyCheck } from "@/lib/server/key-checks.server";
import type { KeySource } from "@/lib/server/organisation-keys.server";
import { staffTime } from "@/lib/staff-time";
import ImportIcon from "../jobs/ImportIcon";
import ExternalLink from "../ui/ExternalLink";
import { Card } from "../ui/Grid";
import Rows, { Row } from "../ui/Rows";
import { StaffSentence } from "../ui/StaffMember";
import Strip from "../ui/Strip";
import { keysCopy } from "./copy";
import styles from "./Keys.module.css";
import PasteKey, { type PasteKeyAction } from "./PasteKey";

/** What the Keys page shows of one key: where it comes from, and what asking the service with it came to. */
export type KeyView = { service: KeyService; source: KeySource; check?: KeyCheck };

/**
 * How the service stands, as a strip: green, what it named, linked to its
 * page there, where asking it with its main key worked; red where it
 * didn't; amber where there's no key to ask with.
 */
function Stands({ main }: { main: KeyView }) {
  const { stands } = keysCopy;
  if (main.source.from === "none") return <Strip tone="amber">{stands.none}</Strip>;
  const check = main.check!;
  if (check.works) {
    return (
      <Strip tone="green">
        <span>
          {stands.works.before}
          <ExternalLink href={check.link}>{check.said}</ExternalLink>
          {stands.works.after}
        </span>
      </Strip>
    );
  }
  const said = check.kind === "unauthorised" || check.kind === "rate-limited" ? stands[check.kind] : stands.other;
  return <Strip tone="red">{said}</Strip>;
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
 * An outside service's card on the Keys page: its mark and name, how it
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
      <Stands main={views[0]} />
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
