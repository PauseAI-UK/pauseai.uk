import type { ButtonHTMLAttributes, ReactNode } from "react";
import styles from "./ChoiceGroups.module.css";

/**
 * In a menu's box, groups of choices: a row each, ruled apart, its choices
 * opening under it (ChoiceGroup), or itself the choice (LoneChoice). With
 * `heading`, words over them, in line with their names and ruled off from
 * them as they are from each other. `within` a group, they're its choices,
 * set in under its row.
 */
export default function ChoiceGroups({
  heading,
  within = false,
  children,
}: {
  heading?: ReactNode;
  within?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      {heading && <p className={styles.heading}>{heading}</p>}
      <div className={within ? styles.within : styles.groups}>{children}</div>
    </>
  );
}

/**
 * A group: its name, with `detail` quiet after it, such as how many choices
 * it has, and a › that turns as it opens; its choices (`children`) under
 * it once it's open. `name` is the same for every group of one menu, and no
 * other's on the page, so opening one closes the last. With `keepFocus`,
 * pressing its row leaves the focus where it was, such as in a letter
 * being written. `onToggle` is called once it has opened or closed. `value`
 * says which group it is, for what opens one by itself to find it
 * (FilterBarLines).
 */
export function ChoiceGroup({
  name,
  value,
  label,
  detail,
  keepFocus = false,
  onToggle,
  children,
}: {
  name: string;
  value?: string;
  label: ReactNode;
  detail?: ReactNode;
  keepFocus?: boolean;
  onToggle?: () => void;
  children: ReactNode;
}) {
  return (
    <details name={name} data-value={value} className={styles.group} onToggle={onToggle}>
      <summary onMouseDown={keepFocus ? (event) => event.preventDefault() : undefined}>
        <span className={styles.label}>{label}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </summary>
      {children}
    </details>
  );
}

/**
 * A group of one, in a group's place: its row is the choice, a button, with
 * `detail` quiet after its words, and no › as nothing opens.
 */
export function LoneChoice({
  label,
  detail,
  ...button
}: { label: ReactNode; detail?: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <div className={styles.group}>
      <button type="button" className={styles.lone} {...button}>
        <span className={styles.label}>{label}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </button>
    </div>
  );
}
