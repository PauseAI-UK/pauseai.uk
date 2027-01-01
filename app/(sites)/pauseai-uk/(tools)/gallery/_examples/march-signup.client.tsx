"use client";

// The march sign-up's examples that call back: the cards, whose callbacks
// log, and the form, alone and in the register band, whose register is a
// stand-in that logs what it's sent, and either fails as if the site couldn't
// be reached, so the form stays put, or takes the sign-up, so what comes
// after takes the form's place.
import { freezeMarchesWritten } from "@/lib/content/freeze-signups";
import type { MarchRegisterResult } from "@/lib/march-registration";
import MarchSignupFrame from "@/app/(sites)/_components/MarchSignupFrame";
import MarchSignups from "@/app/(sites)/_components/MarchSignups";
import { REGISTER } from "@/app/(sites)/pauseai-uk/(march)/_components/march-words";
import ShareCard from "@/app/(sites)/pauseai-uk/(march)/_components/ShareCard";
import SignupFlow from "@/app/(sites)/pauseai-uk/(march)/_components/SignupFlow";
import SignupRegister from "@/app/(sites)/_components/SignupRegister";
import FreezeChoice from "@/app/(sites)/_components/FreezeChoice";
import FreezeCityField from "@/app/(sites)/_components/FreezeCityField";
import { exampleCities, exampleCountries, findExampleCities } from "@/app/(sites)/_components/FreezeCityField.examples";
import FreezeCombo from "@/app/(sites)/_components/FreezeCombo";
import FreezeCountryField from "@/app/(sites)/_components/FreezeCountryField";
import FreezePhoneField from "@/app/(sites)/_components/FreezePhoneField";
import FreezeRegisterForm from "@/app/(sites)/_components/FreezeRegisterForm";
import FreezeSignupForm from "@/app/(sites)/_components/FreezeSignupForm";
import { exampleCounts } from "@/app/(sites)/_components/FreezeSignupForm.examples";
import SignupWhere from "@/app/(sites)/_components/SignupWhere";
import freeze from "@/app/(sites)/safeai-us/freeze.module.css";
import { useRef, type ReactNode } from "react";
import { Controlled, Logged } from "../_components/wiring";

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
            <FreezeChoice own="london">
              <SignupRegister
                form={
                  <SignupFlow
                    marches={freezeMarchesWritten}
                    counts={exampleCounts}
                    countries={exampleCountries}
                    findCities={findExampleCities}
                    register={(id, input) => {
                      log("chose")(id);
                      return loggedRegister(log)(input);
                    }}
                  />
                }
                {...REGISTER}
              />
            </FreezeChoice>
          </MarchSignups>
        </MarchSignupFrame>
      )}
    </Logged>
  );
}

export function ShareCardExample() {
  return (
    <Logged>
      {(log) =>
        card(
          <ShareCard
            march={freezeMarchesWritten.london}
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

/** The March to Freeze AI's form, in its site's blue, sent to a stand-in that takes every sign-up. */
export function FreezeRegisterFormExample() {
  return (
    <Logged>
      {(log) => (
        <div className={freeze.colours}>
          {card(
            <FreezeChoice own="san-francisco">
              <FreezeRegisterForm
                marches={freezeMarchesWritten}
                counts={exampleCounts}
                countries={exampleCountries}
                findCities={findExampleCities}
                register={async (id, input) => {
                  log("register")(id, input);
                  return { ok: true };
                }}
              />
            </FreezeChoice>,
          )}
        </div>
      )}
    </Logged>
  );
}

/** The March to Freeze AI's form on its own, sent to the stand-in that fails, so the form stays put. */
export function FreezeSignupFormExample() {
  return (
    <Logged>
      {(log) => (
        <div className={freeze.colours}>
          {card(
            <FreezeChoice own="san-francisco">
              <FreezeSignupForm
                marches={freezeMarchesWritten}
                counts={exampleCounts}
                countries={exampleCountries}
                findCities={findExampleCities}
                register={(id, input) => {
                  log("chose")(id);
                  return loggedRegister(log)(input);
                }}
                onRegistered={log("onRegistered")}
                motion="still"
                onLeft={log("onLeft")}
              />
            </FreezeChoice>,
          )}
        </div>
      )}
    </Logged>
  );
}

/**
 * The hero's choice of where to march, on the blue it's read on, over the
 * form it goes down to: a lozenge chosen above is chosen on the form.
 */
export function SignupWhereExample() {
  return (
    <Logged>
      {(log) => (
        <div className={freeze.colours}>
          <FreezeChoice own="san-francisco">
            <div className={freeze["blue-band"]} style={{ padding: 24 }}>
              <div style={{ padding: 24, background: "var(--ink)", color: "var(--white)" }}>
                <SignupWhere />
              </div>
            </div>
            <div id="register">
              {card(
                <FreezeSignupForm
                  marches={freezeMarchesWritten}
                  counts={exampleCounts}
                  countries={exampleCountries}
                  findCities={findExampleCities}
                  register={(id, input) => {
                    log("chose")(id);
                    return loggedRegister(log)(input);
                  }}
                  onRegistered={log("onRegistered")}
                  motion="still"
                  onLeft={log("onLeft")}
                />,
              )}
            </div>
          </FreezeChoice>
        </div>
      )}
    </Logged>
  );
}

/** The country field, holding which of its made-up countries is chosen. */
export function FreezeCountryFieldExample() {
  const countries = ["Freedonia", "Ruritania", "Grand Fenwick"];
  return (
    <div className={freeze.colours}>
      {card(
        <Controlled initial={0} show={(chosen) => countries[chosen]}>
          {(chosen, setChosen) => (
            <FreezeCountryField
              label="Country"
              hint="Type to search, or pick from the list."
              none="No country by that name."
              options={countries}
              chosen={chosen}
              onChoose={setChosen}
            />
          )}
        </Controlled>,
      )}
    </div>
  );
}

/** The phone number, holding its country: Norway till another is picked. */
export function FreezePhoneFieldExample() {
  return (
    <div className={freeze.colours}>
      {card(
        <Controlled<string | null> initial="NO" show={(code) => code ?? "The place's own"}>
          {(code, setCode) => (
            <FreezePhoneField
              label="Phone"
              optional="Optional"
              hint="For text updates"
              countries={exampleCountries}
              country={code ?? "NO"}
              onCountry={setCode}
            />
          )}
        </Controlled>,
      )}
    </div>
  );
}

/** The city field, in Germany, holding the city picked: empty, with one picked already, or sent with none, which `problem` says. */
export function FreezeCityFieldExample({ picked, problem = null }: { picked: boolean; problem?: string | null }) {
  const box = useRef<HTMLInputElement>(null);
  return (
    <div className={freeze.colours}>
      {card(
        <Controlled initial={picked ? exampleCities[2] : null} show={(city) => city?.name ?? "No city picked"}>
          {(city, setCity) => (
            <FreezeCityField
              country={exampleCountries[1]}
              picked={city}
              onPick={setCity}
              find={findExampleCities}
              problem={problem}
              box={box}
            />
          )}
        </Controlled>,
      )}
    </div>
  );
}

/** The box and list on their own, listing three made-up choices whatever is typed, the second chosen. */
export function FreezeComboExample() {
  const choices = ["Apples", "Pears", "Plums"];
  return (
    <div className={freeze.colours}>
      {card(
        <Logged>
          {(log) => (
            <FreezeCombo
              label="Fruit"
              problem={null}
              hint="Type, or pick from the list."
              none="No fruit by that name."
              value=""
              placeholder={choices[1]}
              options={choices.map((choice, at) => ({ key: at, label: choice, chosen: at === 1 }))}
              settled
              startOn={1}
              mark
              onOpen={log("onOpen")}
              onType={log("onType")}
              onClose={log("onClose")}
              onChoose={log("onChoose")}
            />
          )}
        </Logged>,
      )}
    </div>
  );
}
