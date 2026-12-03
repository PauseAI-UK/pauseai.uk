"use client";

import { useId, type ReactNode } from "react";
import Bubble from "@/components/ui/Bubble";
import type { FormResult } from "@/lib/form-result";
import MenuSubmit from "../ui/MenuSubmit";
import MoreMenu from "../ui/MoreMenu";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./Watching.module.css";
import WatcherList, { type WatcherRow } from "./WatcherList";
import { emailCopy } from "./copy";

const copy = emailCopy.watching;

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
  action: (form: FormData) => Promise<FormResult<"gone">>;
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
 * The top right of a broadcast's, mailing's or campaign's page. With
 * `watch`: who's watching it, quietly, an eye and "Watching · 3" if you are
 * or how many are if not, which opens on hover, focus or a tap a bubble of
 * who they are and why; then ⋯, a menu of what else can be done with it,
 * `children`, each a menu's item, such as Copy or Edit, and last Watch or
 * Stop watching. That form sends `watch` as "on" or "off", and is refused,
 * at the page's top, for a thing deleted since. Without `watch`, the menu
 * of `children` alone.
 */
export default function Watching({ watch, children }: { watch?: Watch; children?: ReactNode }) {
  const id = useId();
  if (!watch) {
    return (
      <MoreMenu id={`more-${id}`} name={copy.more}>
        {children}
      </MoreMenu>
    );
  }
  const { watchers, you, name, value, action } = watch;
  const watching = watchers.some((watcher) => watcher.email === you);
  return (
    <span className={styles.corner}>
      <Bubble
        id={`watching-${id}`}
        trigger={styles.fact}
        name={copy.name(watching, watchers.length)}
        className={styles.bubble}
        label={
          <span className={styles.label}>
            <Eye />
            {watching ? copy.youWatch(watchers.length) : copy.othersWatch(watchers.length)}
          </span>
        }
        hover
      >
        <div className={styles.box}>
          <WatcherList watchers={watchers} heading={copy.heading} none={copy.nobody} />
        </div>
      </Bubble>
      <MoreMenu id={`more-${id}`} name={copy.more}>
        {children}
        <ResultForm action={action} says={copy.refusals} atTop={["gone"]}>
          <input type="hidden" name={name} value={value} />
          <input type="hidden" name="watch" value={watching ? "off" : "on"} />
          <MenuSubmit>{watching ? copy.stop : copy.start}</MenuSubmit>
          <Refusal />
        </ResultForm>
      </MoreMenu>
    </span>
  );
}
