"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { m } from "../../_components/classes";
import styles from "../freeze.module.css";

/** `text` as what's typed is compared: lower case, without its accents. */
const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Whether `name`, from the start of one of its words, starts with `typed`: "king" finds "United Kingdom". */
const starts = (name: string, typed: string) =>
  plain(name)
    .split(/\s+/)
    .some((_, at, words) => words.slice(at).join(" ").startsWith(typed));

/**
 * The form's country field: one of `options`, typed to search or picked
 * from the list. Its box shows the one `chosen`, by its place in `options`.
 * Focusing or clicking it empties it to search, the one chosen greyed in it,
 * and lists them all; typing lists those a word of whose name starts with
 * what's typed. The arrow keys move through the list, Enter or a click
 * chooses one (`onChoose`), and Escape, or leaving the box, puts it back as
 * it was. `hint` goes under it, and `none` is what the list says when
 * nothing matches.
 */
export default function FreezeCountryField({
  label,
  hint,
  none,
  options,
  chosen,
  onChoose,
}: {
  label: string;
  hint: string;
  none: string;
  options: readonly string[];
  chosen: number;
  onChoose: (index: number) => void;
}) {
  const id = useId();
  // What's typed to search, or null while the box shows the one chosen.
  const [typed, setTyped] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  // Which of the matches the arrow keys are on.
  const [active, setActive] = useState(0);

  const sought = plain((typed ?? "").trim());
  const matches = options.map((_, index) => index).filter((index) => starts(options[index], sought));

  function close() {
    setOpen(false);
    setTyped(null);
  }

  function choose(index: number) {
    onChoose(index);
    close();
  }

  /** Lists every option, the arrow keys on the one chosen. */
  function listAll() {
    setOpen(true);
    setTyped("");
    setActive(chosen);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (open) setActive(Math.min(active + 1, matches.length - 1));
      else listAll();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(Math.max(active - 1, 0));
    } else if (event.key === "Escape") {
      close();
    } else if (event.key === "Enter" && open) {
      // Chooses from the list, rather than sending the form.
      event.preventDefault();
      if (matches.length > 0) choose(matches[active]);
    }
  }

  return (
    <div className={m("field")}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.combo}>
        <input
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && matches.length > 0 ? `${id}-${matches[active]}` : undefined}
          aria-describedby={`${id}-hint`}
          value={typed ?? options[chosen]}
          placeholder={options[chosen]}
          onChange={(event) => {
            setTyped(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={listAll}
          // A click in the box once its list is closed, as after Escape, lists them again.
          onClick={() => {
            if (!open) listAll();
          }}
          onBlur={close}
          onKeyDown={onKeyDown}
        />
        <svg
          className={styles["combo-mark"]}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
        {open && (
          <ul id={`${id}-list`} role="listbox" aria-label={label} className={styles["combo-list"]}>
            {matches.map((index, at) => (
              // Its mouse press is kept from taking focus from the box, which would close the list before the click.
              <li
                key={index}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === chosen}
                data-active={at === active ? "" : undefined}
                className={styles["combo-option"]}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
              >
                {options[index]}
              </li>
            ))}
            {matches.length === 0 && (
              <li role="presentation" className={styles["combo-none"]}>
                {none}
              </li>
            )}
          </ul>
        )}
      </div>
      <p id={`${id}-hint`} className={m("hint")}>
        {hint}
      </p>
    </div>
  );
}
