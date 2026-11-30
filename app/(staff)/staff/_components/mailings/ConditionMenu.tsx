"use client";

import { useId, useRef, useState } from "react";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { NOT_CONDITION } from "@/lib/mailings/doc";
import type { MailingChoice } from "@/lib/mailings/fields";
import Choices from "../ui/Choices";
import { menuClass, menuItemClass, menuItemsClass } from "../ui/Menu";
import { menuRow } from "../ui/MenuSelect";
import NotIcon from "../ui/NotIcon";
import styles from "./ConditionMenu.module.css";
import { partButton } from "./PartBox";
import { mailingsCopy } from "./copy";

const copy = mailingsCopy.mailingEditor;

/**
 * "+ Only those who…", or "Everyone except…" (`not`): a button, in the look
 * of the box it makes (PartBox), whose menu, titled the same, offers who the
 * paragraph at the cursor is for, or isn't. Each group of
 * conditions: one with a single choice, such as having an MP, is chosen
 * there; any other opens its choices beside the menu, searchable where
 * there are many, such as events. Each says how many recipients it takes
 * in. Choosing one calls `choose` with its condition, marked NOT_CONDITION
 * for except. Pressing it keeps the focus where it was, so a letter being
 * written keeps its cursor. It reaches left from its button, its choices
 * opening to its left; or, where both boxes fit to its right, such as
 * under a campaign's letter, right, its choices to its right, so the boxes
 * read in the order they open. On a phone neither fits, and reaching left
 * keeps the choices, and their search, on screen.
 */
/** The menu's box and its choices' box beside it, as wide as each is, in rem, and the gap between: what reaching right needs room for. */
const BOX_REM = 22;
const SIDE_REM = 21;
const GAP_REM = 0.5;

/** The room the two boxes side by side take, in pixels, by the page's rem. */
function roomForBoxes(): number {
  return (BOX_REM + SIDE_REM + GAP_REM) * parseFloat(getComputedStyle(document.documentElement).fontSize);
}

export default function ConditionMenu({
  not,
  conditions,
  recipients,
  choose,
}: {
  not: boolean;
  conditions: MailingChoice[];
  /** How many recipients there are, to say how many all but some is. */
  recipients?: number;
  choose: (condition: string) => void;
}) {
  const id = `${useId().replace(/:/g, "")}-${not ? "except" : "only"}`;
  const title = not ? copy.exceptTitle : copy.onlyTitle;
  // The group whose choices are open beside the menu; none while none is.
  const [open, setOpen] = useState<string>();
  // Whether it reaches right from its button, chosen as it opens, from the room to the button's right.
  const [rightward, setRightward] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const groups = [...new Set(conditions.map((condition) => condition.group!))];
  const inGroup = (group: string) => conditions.filter((condition) => condition.group === group);
  const keep = (event: React.MouseEvent) => event.preventDefault();
  // How many a choice takes in, the way the switch is set.
  const takesIn = (condition: MailingChoice) =>
    not && recipients !== undefined ? recipients - condition.covers! : condition.covers!;
  const pick = (condition: MailingChoice) => {
    menu.current?.hidePopover();
    setOpen(undefined);
    choose(`${not ? NOT_CONDITION : ""}${condition.id}`);
  };
  const choiceRow = (condition: MailingChoice, label: string) => (
    <button type="button" role="menuitem" className={menuRow.row} onMouseDown={keep} onClick={() => pick(condition)}>
      <span className={menuRow.head}>
        <span className={styles.choice}>{label}</span>
        <span className={menuRow.facts}>{copy.covers(takesIn(condition))}</span>
      </span>
    </button>
  );
  const choices = open === undefined ? [] : inGroup(open);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={partButton(not)}
        popoverTarget={id}
        onMouseDown={keep}
        style={{ anchorName: `--${id}` } as React.CSSProperties}
      >
        {not && <NotIcon />}
        {not ? copy.except : copy.addOnlyFor}
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        className={rightward ? `${styles.pop} ${styles.rightward}` : styles.pop}
        role="menu"
        aria-label={title}
        style={
          {
            positionAnchor: `--${id}`,
            "--box-width": `${BOX_REM}rem`,
            "--side-width": `${SIDE_REM}rem`,
            "--boxes-gap": `${GAP_REM}rem`,
          } as React.CSSProperties
        }
        onBeforeToggle={(event) =>
          event.newState === "open" &&
          setRightward(window.innerWidth - button.current!.getBoundingClientRect().left >= roomForBoxes())
        }
        onToggle={(event) => event.newState === "closed" && setOpen(undefined)}
      >
        {open !== undefined && (
          <div className={`${menuClass} ${styles.box} ${styles.side}`}>
            <p className={styles.sideTitle}>{open}</p>
            <Choices
              options={choices.map((condition) => ({ value: condition.id, label: condition.option! }))}
              current={[]}
              search={choices.some((condition) => condition.searchable) ? staffVocabulary.filters.narrow : undefined}
              row={(option) =>
                choiceRow(
                  choices.find((one) => one.id === option.value)!,
                  option.label,
                )
              }
            />
          </div>
        )}
        <div className={`${menuClass} ${styles.box}`}>
          <p className={styles.question}>{title}</p>
          <ul className={menuItemsClass}>
            {groups.map((group) => {
              const all = inGroup(group);
              const one = all.length === 1 && !all[0].searchable ? all[0] : undefined;
              return (
                <li key={group}>
                  {one ? (
                    <button
                      type="button"
                      role="menuitem"
                      className={`${menuItemClass} ${styles.group}`}
                      onMouseDown={keep}
                      onClick={() => pick(one)}
                    >
                      <span className={styles.choice}>{one.label}</span>
                      <span className={styles.covers}>{copy.covers(takesIn(one))}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      aria-expanded={open === group}
                      className={`${menuItemClass} ${styles.group}`}
                      onMouseDown={keep}
                      onClick={() => setOpen(open === group ? undefined : group)}
                    >
                      <span className={styles.choice}>{group}</span>
                      <span className={styles.count}>{copy.choiceCount(all.length)}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </>
  );
}
