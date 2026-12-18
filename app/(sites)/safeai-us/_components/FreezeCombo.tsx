"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { m } from "../../_components/classes";
import styles from "../freeze.module.css";

/** One of the choices in a combo's list: what it shows, and whether it's the one chosen already. */
export type ComboOption = { key: string | number; label: ReactNode; chosen: boolean };

/**
 * A box with a list under it to choose from, typed in to search: the
 * form's country field (FreezeCountryField) and its city field
 * (FreezeCityField), each of which says what's in the list. The box shows
 * `value`, and `placeholder` while that's empty. Focusing or clicking it
 * opens it (`onOpen`), and typing in it tells `onType`. While it's open its
 * list is `options`, the choices for what's typed, or none for null; a
 * list with nothing in it says `none`. The arrow keys move through the
 * list, from `startOn` when it opens and from the first once something is
 * typed, Enter or a click chooses one (`onChoose`, by its place in the
 * list), and Escape, or leaving the box, closes it (`onClose`). `hint` goes
 * under the box, and `children` under that. `mark` draws a mark at the
 * box's end, for a box that lists its choices before anything is typed.
 * `ref` is the box.
 */
export default function FreezeCombo({
  label,
  hint,
  none,
  value,
  placeholder,
  options,
  startOn,
  mark,
  onOpen,
  onType,
  onClose,
  onChoose,
  ref,
  children,
}: {
  label: string;
  hint: string;
  none: string;
  value: string;
  placeholder: string;
  options: readonly ComboOption[] | null;
  startOn: number;
  mark: boolean;
  onOpen: () => void;
  onType: (typed: string) => void;
  onClose: () => void;
  onChoose: (at: number) => void;
  ref?: Ref<HTMLInputElement>;
  children?: ReactNode;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // Which of the list the arrow keys are on.
  const [active, setActive] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  // The list as drawn: none while the box is closed.
  const listed = open ? options : null;
  const choices = listed ?? [];

  // The one the arrow keys are on is kept in view, in a list too long to show whole.
  useEffect(() => {
    list.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [active, listed]);

  function show() {
    setOpen(true);
    setActive(startOn);
    onOpen();
  }

  function close() {
    setOpen(false);
    onClose();
  }

  function choose(at: number) {
    onChoose(at);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (open) setActive(Math.min(active + 1, Math.max(choices.length - 1, 0)));
      else show();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive(Math.max(active - 1, 0));
    } else if (event.key === "Escape") {
      close();
    } else if (event.key === "Enter" && listed) {
      // Chooses from the list, rather than sending the form.
      event.preventDefault();
      if (choices.length > 0) choose(active);
    }
  }

  return (
    <div className={m("field")}>
      <label htmlFor={id}>{label}</label>
      <div className={styles.combo}>
        <input
          ref={ref}
          id={id}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-expanded={listed !== null}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={choices.length > 0 ? `${id}-${choices[active].key}` : undefined}
          aria-describedby={`${id}-hint`}
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            onType(event.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={show}
          // A click in the box once it's closed, as after Escape, opens it again.
          onClick={() => {
            if (!open) show();
          }}
          onBlur={close}
          onKeyDown={onKeyDown}
        />
        {mark && (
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
        )}
        {listed && (
          <ul ref={list} id={`${id}-list`} role="listbox" aria-label={label} className={styles["combo-list"]}>
            {listed.map((option, at) => (
              // Its mouse press is kept from taking focus from the box, which would close the list before the click.
              <li
                key={option.key}
                id={`${id}-${option.key}`}
                role="option"
                aria-selected={option.chosen}
                data-active={at === active ? "" : undefined}
                className={styles["combo-option"]}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(at)}
              >
                {option.label}
              </li>
            ))}
            {listed.length === 0 && (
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
      {children}
    </div>
  );
}
