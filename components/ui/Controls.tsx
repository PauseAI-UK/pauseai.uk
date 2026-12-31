import Link from "next/link";
import {
  Fragment,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from "react";
import { ButtonInside } from "./Button";
import styles from "./Controls.module.css";

// Every form control on the site: a text box, a select, a text area, a file
// picker, a checkbox and a row of choices. Each has the orange focus ring,
// and its height and text size follow the density (styles/tokens.css). A
// label goes round or over it (Field.tsx).

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, "className">;

/**
 * A text, email, search or time field. A day is a DatePicker. `before`,
 * fixed words in grey at the start of the box that can't be typed over,
 * such as the start of a web address that the field ends.
 */
export function TextInput({ before, ...props }: InputProps & { before?: string }) {
  const id = useId();
  if (!before) return <input {...props} className={styles.control} />;
  // The fixed words describe the box, rather than being part of its label's words.
  const describedBy = [id, props["aria-describedby"]].filter(Boolean).join(" ");
  return (
    <span className={`${styles.control} ${styles.before}`}>
      <span id={id} className={styles.fixed} aria-hidden>
        {before}
      </span>
      <input {...props} aria-describedby={describedBy} className={styles.after} />
    </span>
  );
}

export function Select(props: Omit<SelectHTMLAttributes<HTMLSelectElement>, "className">) {
  return <select {...props} className={styles.control} />;
}

export function TextArea(props: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className">) {
  return <textarea {...props} className={`${styles.control} ${styles.textarea}`} />;
}

export function FileInput(props: Omit<InputProps, "type">) {
  return <input {...props} type="file" className={styles.file} />;
}

/**
 * A checkbox with its label beside it. Controlled: `onChange` gets whether
 * it's now ticked. A form sends `value` for it, ticked. `boxed`, the two sit
 * in a box of their own, lit in the accent colour while ticked, for a few
 * choices side by side that should stand out, such as a topic's ways on the
 * contact preferences page.
 */
export function Checkbox({
  id,
  name,
  value,
  checked,
  disabled,
  boxed = false,
  onChange,
  children,
}: {
  id?: string;
  name?: string;
  value?: string;
  checked: boolean;
  disabled?: boolean;
  boxed?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className={boxed ? `${styles.checkboxLabel} ${styles.boxed}` : styles.checkboxLabel} htmlFor={id}>
      <input
        id={id}
        name={name}
        value={value}
        type="checkbox"
        className={styles.checkbox}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{children}</span>
    </label>
  );
}

/**
 * A radio button, for a row whose own label holds it. `onChange` says it's
 * been chosen; `checked`, if given, says whether it is.
 */
export function Radio({
  name,
  value,
  checked,
  onChange,
}: {
  name: string;
  value: string | number;
  checked?: boolean;
  onChange: () => void;
}) {
  return <input type="radio" name={name} value={value} checked={checked} onChange={onChange} />;
}

/**
 * A row of buttons any of which can be on, as Segmented's look, with a
 * lighter `joiner` ("or") between each if given, e.g. the topics a broadcast goes
 * under. Each says whether it's pressed. `values` are those on; one change
 * gives them all, in the options' order. `min` of them stay on: the last
 * one on can't be turned off. `disabled`, none can be changed; `busy`,
 * a change is on its way, so clicks do nothing, and the button it came
 * from (`waiting`) shows a spinner. Nothing else looks different, as a
 * cursor that flickers to "not allowed" on each click would.
 */
export function Toggles<T extends string>({
  label,
  options,
  values,
  onChange,
  joiner,
  min = 0,
  disabled = false,
  busy = false,
  waiting,
}: {
  label: string;
  options: { value: T; label: string }[];
  values: T[];
  onChange: (values: T[]) => void;
  joiner?: string;
  min?: number;
  disabled?: boolean;
  busy?: boolean;
  waiting?: T;
}) {
  const toggle = (value: T) => {
    const on = values.includes(value);
    if (busy || (on && values.length <= min)) return;
    onChange(options.map((o) => o.value).filter((one) => (one === value ? !on : values.includes(one))));
  };
  return (
    <div className={styles.segmented} role="group" aria-label={label} aria-busy={busy || undefined}>
      {options.map((o, i) => (
        <Fragment key={o.value}>
          {i > 0 && joiner && (
            <span className={styles.joiner} aria-hidden="true">
              {joiner}
            </span>
          )}
          <button
            type="button"
            aria-pressed={values.includes(o.value)}
            className={styles.segment}
            disabled={disabled}
            aria-busy={(busy && o.value === waiting) || undefined}
            onClick={() => toggle(o.value)}
          >
            <ButtonInside pending={busy && o.value === waiting}>{o.label}</ButtonInside>
          </button>
        </Fragment>
      ))}
    </div>
  );
}

/**
 * A row of mutually exclusive buttons, e.g. a QR code's size; each with an
 * icon before its words if it has one. One `quiet` is set apart from the
 * rest, dashed and grey, for a choice of nothing, such as no answer.
 * `disabled`, none can be picked; an option's own, just it. `busy`, a
 * pick is on its way, so clicks do nothing, and the option picked
 * (`waiting`) shows a spinner. Nothing else looks different, as a cursor
 * that flickers to "not allowed" on each click would.
 */
export function Segmented<T extends string | boolean>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  busy = false,
  waiting,
}: {
  label: string;
  options: { value: T; label: string; icon?: ReactNode; quiet?: boolean; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  busy?: boolean;
  waiting?: T;
}) {
  return (
    <div className={styles.segmented} role="radiogroup" aria-label={label} aria-busy={busy || undefined}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.quiet ? `${styles.segment} ${styles.quiet}` : styles.segment}
          disabled={disabled || o.disabled}
          aria-busy={(busy && o.value === waiting) || undefined}
          onClick={() => !busy && onChange(o.value)}
        >
          <ButtonInside pending={busy && o.value === waiting}>
            {o.icon}
            {o.label}
          </ButtonInside>
        </button>
      ))}
    </div>
  );
}

/** A row of links in Segmented's look, one of them to the page they're on, `current`, such as the universities' open letters. */
export function SegmentedLinks({
  label,
  links,
  current,
}: {
  label: string;
  links: readonly { label: string; href: string }[];
  current: string;
}) {
  return (
    <nav className={styles.segmented} aria-label={label}>
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className={styles.segment}
          aria-current={link.href === current ? "page" : undefined}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
