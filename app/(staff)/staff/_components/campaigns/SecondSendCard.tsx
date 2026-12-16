import { Fragment } from "react";
import { ButtonLink } from "@/components/ui/Button";
import { Muted } from "@/components/ui/Text";
import type { Organisation } from "@/lib/organisations";
import type { SecondSend } from "@/lib/campaigns/second-send.server";
import { sendsAt } from "@/lib/staff-time";
import When from "../ui/When";
import { Card } from "../ui/Grid";
import { campaignsCopy } from "./copy";
import styles from "./SecondSendCard.module.css";

const copy = campaignsCopy.secondSend;

/**
 * A campaign's second send, on its page, under its letter: when it goes, its opening line and
 * how many of its letters stand each way; or that it has none. Its button
 * sets it up or changes it.
 */
export default function SecondSendCard({
  secondSend,
  path,
  organisation,
}: {
  secondSend: SecondSend;
  /** The campaign's staff page. */
  path: string;
  organisation: Organisation;
}) {
  const counted = (Object.keys(copy.counts) as (keyof typeof copy.counts)[]).filter(
    (state) => secondSend.counts[state],
  );
  return (
    <Card
      look="aside"
      title={copy.title}
      id="second-send"
      action={
        <ButtonLink variant="ghost" size="small" href={`${path}/second-send`}>
          {secondSend.at ? copy.change : copy.set}
        </ButtonLink>
      }
    >
      {secondSend.at ? (
        <dl className={styles.facts}>
          <dt>{copy.when}</dt>
          <dd>
            <When at={sendsAt(secondSend.at)} organisation={organisation} />
          </dd>
          <dt>{copy.opening}</dt>
          <dd className={styles.opening}>{secondSend.opening}</dd>
          {counted.map((state) => (
            <Fragment key={state}>
              <dt>{copy.counts[state]}</dt>
              <dd>{secondSend.counts[state]}</dd>
            </Fragment>
          ))}
        </dl>
      ) : (
        <Muted>{copy.none}</Muted>
      )}
    </Card>
  );
}
