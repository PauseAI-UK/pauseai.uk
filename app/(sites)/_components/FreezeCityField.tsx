"use client";

import { useRef, useState, type RefObject } from "react";
import { freezeCityCopy as copy } from "@/lib/content/freeze-signups";
import { cityPlace, comparable, type ListedCountry, type OfferedCity } from "@/lib/supporters/cities";
import styles from "./freeze-form.module.css";
import FreezeCombo from "./FreezeCombo";

/** Asks the site for the cities of the country with the code `country` that match what's `typed`. */
export type FindCities = (country: string, typed: string) => Promise<OfferedCity[]>;

/**
 * The form's city field, on a sign-up that asks a city: someone types
 * their city's name and picks it from the cities of `country` that match
 * (FreezeCombo), which `find` asks the site for as they type, as the list
 * of the world's cities is too big to send a browser. Until the answer to
 * what's typed comes, the last answer stays listed, and Enter picks none of
 * it. Each is listed by
 * its name, with what tells it from another of that name
 * (cityPlace()). Picking one tells `onPick`, and the box then shows its
 * name, over a line that says which city it is, with a button to pick
 * another. Typing again unpicks it (`onPick` with null), as what's typed is
 * no city until it's picked. Leaving the box with the whole name of one of
 * the cities listed typed picks that city. The list says so when no city
 * of the country matches, or when the cities couldn't be asked for.
 * `problem` is what's wrong with it, said over its box, as when the form was
 * sent with none picked. `box` is its box, for whatever draws it to put
 * the keys there.
 */
export default function FreezeCityField({
  country,
  picked,
  onPick,
  find,
  problem,
  box,
}: {
  country: ListedCountry;
  picked: OfferedCity | null;
  onPick: (city: OfferedCity | null) => void;
  find: FindCities;
  problem: string | null;
  box: RefObject<HTMLInputElement | null>;
}) {
  // What's typed, which is the name of the city picked once one is.
  const [typed, setTyped] = useState(picked?.name ?? "");
  // The cities that match what's typed: null before any answer, and "failed" when they couldn't be asked for.
  const [found, setFound] = useState<OfferedCity[] | "failed" | null>(null);
  // What was typed when the cities listed were asked for, which until the next answer comes isn't what's typed now.
  const [answers, setAnswers] = useState("");
  // How many times the cities have been asked for, so only the answer to the latest is listed.
  const asked = useRef(0);

  const cities = Array.isArray(found) ? found : [];

  async function search(text: string) {
    setTyped(text);
    onPick(null);
    const mine = ++asked.current;
    const sought = text.trim();
    if (!sought) {
      setFound(null);
      return;
    }
    let answer: OfferedCity[] | "failed";
    try {
      answer = await find(country.code, sought);
    } catch {
      // The site couldn't be reached, or erred.
      answer = "failed";
    }
    if (mine === asked.current) {
      setFound(answer);
      setAnswers(sought);
    }
  }

  /** Picks `city`, with its name in the box, and nothing listed until something else is typed. */
  function pick(city: OfferedCity) {
    onPick(city);
    setTyped(city.name);
    setFound(null);
    asked.current++;
  }

  /** The city listed whose whole name is what's typed, in its own letters or in English, whatever its case or accents. */
  function typedWhole(): OfferedCity | undefined {
    const wanted = comparable(typed);
    return cities.find((city) =>
      [city.name, city.english].some((name) => name !== null && comparable(name) === wanted),
    );
  }

  /** Empties the box to pick another, with the keys back in it. */
  function change() {
    void search("");
    box.current!.focus();
  }

  return (
    <FreezeCombo
      ref={box}
      label={copy.label}
      problem={problem}
      hint={copy.hint}
      none={found === "failed" ? copy.failed : copy.none(country.name)}
      value={typed}
      placeholder={copy.placeholder(country.name)}
      options={
        found === null
          ? null
          : cities.map((city) => ({
              key: city.id,
              label: (
                <span className={styles["city-option"]}>
                  <span className={styles["city-name"]}>{city.name}</span>
                  <span className={styles["city-place"]}>{cityPlace(city, country.name)}</span>
                </span>
              ),
              chosen: city.id === picked?.id,
            }))
      }
      settled={answers === typed.trim()}
      startOn={0}
      mark={false}
      onOpen={() => {}}
      onType={(text) => void search(text)}
      onClose={() => {
        const whole = typedWhole();
        if (whole) pick(whole);
      }}
      onChoose={(at) => pick(cities[at])}
    >
      {picked && (
        <p className={styles["city-picked"]}>
          <svg
            className={styles["city-tick"]}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M20 6 9 17l-5-5" />
          </svg>
          <span>
            {picked.name}, {cityPlace(picked, country.name)}
          </span>
          <button type="button" className={styles["city-change"]} onClick={change}>
            {copy.change}
          </button>
        </p>
      )}
    </FreezeCombo>
  );
}
