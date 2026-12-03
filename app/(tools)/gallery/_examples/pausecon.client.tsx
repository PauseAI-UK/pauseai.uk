"use client";

// PauseCon's examples that call back: the sign-up form, and its page, whose
// sending is a stand-in that logs what it's sent and answers as the example
// says.
import MarchSignupFrame from "@/app/(march)/_components/MarchSignupFrame";
import PauseConSignUp from "@/app/(march)/pausecon-london-2027/_components/PauseConSignUp";
import SignUpForm from "@/app/(march)/pausecon-london-2027/_components/SignUpForm";
import type { PauseConSignupResult } from "@/lib/conferences/pausecon-london-2027";
import { Logged } from "../_components/wiring";

/** A sign-up with a day of each kind, a bed asked for, as the route answers it. */
export const SIGNED_UP_EXAMPLE: Extract<PauseConSignupResult, { ok: true }> = {
  ok: true,
  days: [
    { day: "saturday", status: "registered", url: "https://luma.com/example-saturday" },
    { day: "panel", status: "pending", url: "https://luma.com/example-panel" },
    { day: "lobby", status: "not-registered", url: "https://luma.com/example-lobby" },
  ],
  bed: true,
  waiting: true,
};

/** The form on its own, at the width it has on its page: sending it says there's something to fix. */
export function SignUpFormExample() {
  return (
    <Logged>
      {(log) => (
        <MarchSignupFrame>
          <div style={{ maxWidth: 780, padding: 24, background: "var(--surface-2)" }}>
            <SignUpForm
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
