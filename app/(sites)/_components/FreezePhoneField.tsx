import { freezeChoiceCopy } from "@/lib/content/freeze-signups";
import type { ListedCountry } from "@/lib/supporters/cities";
import { m } from "./classes";
import styles from "./freeze-form.module.css";

/**
 * The form's phone number, which it needn't be given: its country's calling
 * code, picked from `countries`, those whose code is known, beside the
 * number. `country` is the one it's from, and `onCountry` is told of one
 * picked, or kept as a number is typed, so choosing another place to march
 * doesn't change what a number already typed means; an emptied box goes
 * back to null, the place's own. A number typed with a + is read by the code it has.
 */
export default function FreezePhoneField({
  label,
  optional,
  hint,
  countries,
  country,
  onCountry,
}: {
  label: string;
  optional: string;
  hint: string;
  countries: readonly ListedCountry[];
  country: string;
  onCountry: (code: string | null) => void;
}) {
  const offered = countries.filter((each) => each.callingCode !== null);
  return (
    <div className={m("field")}>
      <label htmlFor="phone">
        {label} <span className={m("optional")}>{optional}</span>
      </label>
      <div className={styles.phone}>
        {/* The list, see-through, over the code alone, as its own box would show the whole of the country's name. */}
        <div className={styles["phone-code"]}>
          <span aria-hidden="true">{offered.find((each) => each.code === country)!.callingCode}</span>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
            <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <select
            aria-label={freezeChoiceCopy.callingCode}
            autoComplete="off"
            value={country}
            onChange={(e) => onCountry(e.target.value)}
          >
            {offered.map(({ code, name, callingCode }) => (
              <option key={code} value={code}>
                {name} ({callingCode})
              </option>
            ))}
          </select>
        </div>
        <input
          id="phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          onChange={(e) => onCountry(e.target.value ? country : null)}
        />
      </div>
      {hint && <p className={m("hint")}>{hint}</p>}
    </div>
  );
}
