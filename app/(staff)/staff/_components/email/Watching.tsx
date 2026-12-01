"use client";

import { useId } from "react";
import Bubble from "@/components/ui/Bubble";
import { buttonClass } from "@/components/ui/Button";
import { SubmitButton } from "@/components/ui/SubmitButton";
import type { FormResult } from "@/lib/form-result";
import { Refusal, ResultForm } from "../ui/ResultForm";
import styles from "./Watching.module.css";
import WatcherList, { type WatcherRow } from "./WatcherList";
import { emailCopy } from "./copy";

const copy = emailCopy.watching;

/**
 * Watch, at the top right of a broadcast's, mailing's or campaign's page:
 * "Watching 2" if `you` are, "Watch 1" if not, the number being how many
 * are. It opens a bubble of who's watching, each with why, and Watch or
 * Stop watching for you, which `action` does: the form sends `name` as
 * `value`, the thing's ID or slug, and `watch` as "on" or "off". Refused
 * for a thing deleted since, it says so at the page's top.
 */
export default function Watching({
  watchers,
  you,
  name,
  value,
  action,
}: {
  watchers: WatcherRow[];
  you: string;
  name: "id" | "slug";
  value: string | number;
  action: (form: FormData) => Promise<FormResult<"gone">>;
}) {
  const id = `watching-${useId()}`;
  const watching = watchers.some((watcher) => watcher.email === you);
  return (
    <Bubble
      id={id}
      trigger={buttonClass({ variant: "ghost", size: "small", fit: true })}
      name={copy.name(watching, watchers.length)}
      className={styles.bubble}
      label={
        <span className={styles.label}>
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
          {watching ? copy.watching : copy.watch}
          <span className={styles.count}>{watchers.length}</span>
        </span>
      }
    >
      <div className={styles.box}>
        <WatcherList watchers={watchers} heading={copy.heading} none={copy.nobody} />
        <ResultForm action={action} says={copy.refusals} atTop={["gone"]} className={styles.form}>
          <input type="hidden" name={name} value={value} />
          <input type="hidden" name="watch" value={watching ? "off" : "on"} />
          <SubmitButton variant="ghost" size="small" fit>
            {watching ? copy.stop : copy.start}
          </SubmitButton>
          <Refusal />
        </ResultForm>
      </div>
    </Bubble>
  );
}
