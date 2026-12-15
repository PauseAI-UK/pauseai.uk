"use client";

// The march sign-up's examples that call back: the cards, whose callbacks
// log, and the form and the register band, whose register is a stand-in
// that logs what it's sent and fails as if the site couldn't be reached, so
// the form stays put. The
// March for an AI Treaty's form's stand-in takes the sign-up, so its note
// that they're registered takes the form's place.
import { marchFormAsks, marchFormCopy } from "@/lib/content/march-form";
import { march } from "@/lib/content/pauseai-uk/march";
import type { MarchRegisterResult } from "@/lib/march-registration";
import MarchSignupFrame from "@/app/(sites)/_components/MarchSignupFrame";
import MarchSignups from "@/app/(sites)/_components/MarchSignups";
import { REGISTER } from "@/app/(sites)/pauseai-uk/(march)/_components/march-words";
import ShareCard from "@/app/(sites)/pauseai-uk/(march)/_components/ShareCard";
import SignupFlow from "@/app/(sites)/pauseai-uk/(march)/_components/SignupFlow";
import SignupForm from "@/app/(sites)/_components/SignupForm";
import SignupRegister from "@/app/(sites)/_components/SignupRegister";
import TreatyRegisterForm from "@/app/(sites)/ai-treaty-now/_components/TreatyRegisterForm";
import treaty from "@/app/(sites)/ai-treaty-now/treaty.module.css";
import type { ReactNode } from "react";
import { Logged } from "../_components/wiring";

type Log = (name: string) => (...args: unknown[]) => void;

const loggedRegister =
  (log: Log) =>
  async (input: unknown): Promise<MarchRegisterResult> => {
    log("register")(input);
    throw new Error("The gallery's stand-in for the site, which can't be reached");
  };

/** A card on its own, at the width it has in the register band. */
const card = (children: ReactNode) => (
  <MarchSignupFrame>
    <div style={{ maxWidth: 560, padding: 24 }}>{children}</div>
  </MarchSignupFrame>
);

/** The register band, with the form sent to the stand-in. */
export function SignupRegisterExample() {
  return (
    <Logged>
      {(log) => (
        <MarchSignupFrame>
          <MarchSignups signups={1234}>
            <SignupRegister form={<SignupFlow register={loggedRegister(log)} />} {...REGISTER} />
          </MarchSignups>
        </MarchSignupFrame>
      )}
    </Logged>
  );
}

/** The form on its own, sent to the stand-in. */
export function SignupFormExample() {
  return (
    <Logged>
      {(log) =>
        card(
          <SignupForm
            signups={1234}
            register={loggedRegister(log)}
            onRegistered={log("onRegistered")}
            motion="still"
            onLeft={log("onLeft")}
            copy={marchFormCopy}
            lumaUrl={march.lumaUrl}
            privacyHref="/privacy"
            asks={marchFormAsks}
          />,
        )
      }
    </Logged>
  );
}

export function ShareCardExample() {
  return (
    <Logged>
      {(log) =>
        card(
          <ShareCard
            email="testy@example.org"
            onRegisterAnother={log("onRegisterAnother")}
            motion="still"
            onLeft={log("onLeft")}
          />,
        )
      }
    </Logged>
  );
}

/** The March for an AI Treaty's form, in its site's red and blue, sent to a stand-in that takes every sign-up. */
export function TreatyRegisterFormExample() {
  return (
    <Logged>
      {(log) => (
        <div className={treaty.colours}>
          {card(
            <TreatyRegisterForm
              register={async (input) => {
                log("register")(input);
                return { ok: true };
              }}
            />,
          )}
        </div>
      )}
    </Logged>
  );
}
