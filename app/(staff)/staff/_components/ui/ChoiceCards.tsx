"use client";

import { useId, type ReactNode } from "react";
import styles from "./ChoiceCards.module.css";

/** One of ChoiceCards' choices: what it's picked as, its name, what it means, and an icon at its left if it has one. */
export type ChoiceCard<T extends string> = { value: T; name: string; about: string; icon?: ReactNode };

/**
 * A choice of one of a few, each a large button: its name, and under that
 * what it means, with an icon at its left where it has one. Each is named by
 * its name alone, what it means its description. `value` is null until one
 * is picked. The one picked is edged in the accent.
 */
export default function ChoiceCards<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ChoiceCard<T>[];
  value: T | null;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className={styles.choices} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          aria-labelledby={`${id}-${option.value}`}
          aria-describedby={`${id}-${option.value}-about`}
          className={styles.choice}
          data-icon={option.icon ? true : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          <span className={styles.name} id={`${id}-${option.value}`}>
            {option.name}
          </span>
          <span className={styles.about} id={`${id}-${option.value}-about`}>
            {option.about}
          </span>
        </button>
      ))}
    </div>
  );
}
