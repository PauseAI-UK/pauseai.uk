"use client";

// PauseCon's examples that call back: the sign-up form and the nights form,
// and their pages, whose sending is a stand-in that logs what it's sent and
// answers as the example says.
import MarchSignupFrame from "@/app/(sites)/_components/MarchSignupFrame";
import NightsForm from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/NightsForm";
import PauseConNights from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConNights";
import PauseConSignUp from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/PauseConSignUp";
import SignUpForm from "@/app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/_components/SignUpForm";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-uk-2027";
import type { NightsOpened, NightsResult } from "@/lib/conferences/pausecon-nights";
import { EXAMPLE_NIGHTS } from "./pausecon.examples";
import { Logged } from "../_components/wiring";

/**
 * The form on its own, at the width it has on its page: sending it says
 * there's something to fix. Not `bedsOpen`, once accommodation has closed.
 */
export function SignUpFormExample({ bedsOpen = true }: { bedsOpen?: boolean }) {
  return (
    <Logged>
      {(log) => (
        <MarchSignupFrame>
          <div style={{ maxWidth: 780, padding: 24, background: "var(--surface-2)" }}>
            <SignUpForm
              bedsOpen={bedsOpen}
              signUp={async (input) => {
                log("signUp")(input);
                return { ok: false, reason: "invalid", fields: { days: "missing", name: "missing" } };
              }}
              onSignedUp={log("onSignedUp")}
              onAlready={log("onAlready")}
            />
          </div>
        </MarchSignupFrame>
      )}
    </Logged>
  );
}

/** The form's page, whose form is answered with `answer` when it's sent. */
export function PauseConSignUpExample({ open = true, answer }: { open?: boolean; answer: PauseConSignupResult }) {
  return (
    <Logged>
      {(log) => (
        <MarchSignupFrame>
          <PauseConSignUp
            open={open}
            bedsOpen
            signUp={async (input) => {
              log("signUp")(input);
              return answer;
            }}
          />
        </MarchSignupFrame>
      )}
    </Logged>
  );
}

/** The nights form on its own, at the width it has on its page: sending it says there's something to fix. */
export function NightsFormExample() {
  return (
    <Logged>
      {(log) => (
        <MarchSignupFrame>
          <div style={{ maxWidth: 780, padding: 24, background: "var(--surface-2)" }}>
            <NightsForm
              token="example"
              offered={EXAMPLE_NIGHTS}
              send={async (input) => {
                log("send")(input);
                return { ok: false, reason: "invalid", fields: { emergency: "missing", nights: "missing" } };
              }}
              onAfter={log("onAfter")}
            />
          </div>
        </MarchSignupFrame>
      )}
    </Logged>
  );
}

/** The nights page, for a link that opens `opened`, whose form is answered with `answer` when it's sent. */
export function PauseConNightsExample({ opened, answer }: { opened: NightsOpened; answer: NightsResult }) {
  return (
    <Logged>
      {(log) => (
        <MarchSignupFrame>
          <PauseConNights
            token="example"
            opened={opened}
            send={async (input) => {
              log("send")(input);
              return answer;
            }}
          />
        </MarchSignupFrame>
      )}
    </Logged>
  );
}
