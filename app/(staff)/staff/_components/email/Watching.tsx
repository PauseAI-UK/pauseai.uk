"use client";

import { Children, Fragment, useId, type ReactNode } from "react";
import Bubble from "@/components/ui/Bubble";
import type { FormResult } from "@/lib/form-result";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./Watching.module.css";
import WatcherList, { type WatcherRow } from "./WatcherList";
import { emailCopy } from "./copy";

const copy = emailCopy.watching;

/** What starts or stops someone watching a thing: sent `name` as `value`, the thing's ID or slug, and `watch`. */
export type WatchAction = (form: FormData) => Promise<FormResult<"gone">>;

/**
 * What the top right of a page needs to show who watches its thing: who
 * does (`watchers`), who's looking (`you`), and what starts or stops them
 * watching (`action`), which is sent `name` as `value`, the thing's ID or
 * slug.
 */
export type Watch = {
  watchers: WatcherRow[];
  you: string;
  name: "id" | "slug";
  value: string | number;
  action: WatchAction;
};

/** An eye, as tall as the words beside it. */
function Eye() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

/**
 * Watch, or Stop watching for one `watching`, at the foot of a bubble of who
 * watches a thing, on the right under a rule: it sends `name` as `value`, the
 * thing's ID or slug, and `watch` as "on" or "off", to `action`, refused, at
 * the page's top, for a thing deleted since.
 */
export function WatchForm({
  name,
  value,
  watching,
  action,
}: {
  name: string;
  value: string | number;
  watching: boolean;
  action: WatchAction;
}) {
  return (
    <ResultForm action={action} says={copy.refusals} atTop={["gone"]} className={styles.form}>
      <input type="hidden" name={name} value={value} />
      <input type="hidden" name="watch" value={watching ? "off" : "on"} />
      <SubmitButton variant="ghost" size="small" fit>
        {watching ? copy.stop : copy.start}
      </SubmitButton>
      <Refusal />
    </ResultForm>
  );
}

/** The look of what else the top right offers beside who's watching, such as Copy or Edit: small grey words, as it is. */
export const cornerActionClass = styles.action;

/**
 * The top right of a broadcast's, mailing's or campaign's page, one quiet
 * line of small grey words: with `watch`, who's watching it, an eye and
 * "Watching · 3", how many are, which opens on hover,
 * focus or a tap a bubble of who they are and why, with Watch or Stop
 * watching at its foot (WatchForm); then what else can be done with it,
 * `children`, such as Copy or Edit, each in cornerActionClass's look, " · "
 * between them.
 */
export default function Watching({ watch, children }: { watch?: Watch; children?: ReactNode }) {
  const id = useId();
  const parts = Children.toArray(children);
  if (watch) {
    const { watchers, you, name, value, action } = watch;
    const watching = watchers.some((watcher) => watcher.email === you);
    parts.unshift(
      <Bubble
        key="watching"
        id={`watching-${id}`}
        trigger={styles.fact}
        name={copy.name(watching, watchers.length)}
        className={styles.bubble}
        label={
          <span className={styles.label}>
            <Eye />
            {copy.youWatch(watchers.length)}
          </span>
        }
        hover
      >
        <div className={styles.box}>
          <WatcherList watchers={watchers} heading={copy.heading} none={copy.nobody} />
          <WatchForm name={name} value={value} watching={watching} action={action} />
        </div>
      </Bubble>,
    );
  }
  return (
    <span className={styles.corner}>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <span className={styles.dot} aria-hidden="true">
              ·
            </span>
          )}
          {part}
        </Fragment>
      ))}
    </span>
  );
}
