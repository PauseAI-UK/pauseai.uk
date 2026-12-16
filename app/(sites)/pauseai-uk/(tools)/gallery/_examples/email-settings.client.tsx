"use client";

import EmailSettings from "@/app/(sites)/_components/contact-preferences/EmailSettings";
import { exampleChanged, exampleSaved } from "@/app/(sites)/_components/contact-preferences/EmailSettings.examples";
import SettingsStart from "@/app/(sites)/_components/contact-preferences/SettingsStart";
import { PAUSEAI_UK_ORGANISATION, type Organisation } from "@/lib/organisations";
import type { SettingsView } from "@/lib/supporters/settings-view";
import type { Topic } from "@/lib/supporters/contact-permissions";
import { Logged } from "../_components/wiring";

/** Asking for a link at `organisation`, PauseAI UK unless another is given, its button logging what it would send. */
export function SettingsStartExample({ organisation = PAUSEAI_UK_ORGANISATION }: { organisation?: Organisation }) {
  return (
    <Logged>
      {(log) => (
        <SettingsStart
          days={7}
          name={organisation.name}
          ask={async (form) => {
            log("ask")(Object.fromEntries(form.entries()));
            return { ok: true, sent: String(form.get("email")) };
          }}
        />
      )}
    </Logged>
  );
}

/**
 * The page for `view`, or its link run out with none; from an email's
 * unsubscribe link under `unsubscribe`; a number's link, `number`; at
 * `organisation`, PauseAI UK unless another is given. Each action logs. A
 * save gives the page with its boxes as they were sent, and the others the
 * page as it was.
 */
export function EmailSettingsExample({
  view,
  unsubscribe = null,
  number = false,
  organisation = PAUSEAI_UK_ORGANISATION,
}: {
  view: SettingsView | null;
  unsubscribe?: Topic[] | null;
  number?: boolean;
  organisation?: Organisation;
}) {
  return (
    <Logged>
      {(log) => {
        const same = (name: string) => async (form: FormData) => {
          log(name)(Object.fromEntries(form.entries()));
          return exampleChanged(view);
        };
        return (
          <EmailSettings
            organisation={organisation}
            opened={{ kind: unsubscribe ? "copy" : "link", token: "example", number }}
            unsubscribe={unsubscribe}
            initial={view}
            actions={{
              save: async (form) => {
                log("save")(Object.fromEntries(form.entries()));
                return exampleChanged(view && exampleSaved(view, form, organisation.consent));
              },
              lift: same("lift"),
              stopAll: same("stopAll"),
              unsubscribe: async (form) => {
                log("unsubscribe")(Object.fromEntries(form.entries()));
                return { ok: true, done: true, view };
              },
              resend: same("resend"),
            }}
          />
        );
      }}
    </Logged>
  );
}
