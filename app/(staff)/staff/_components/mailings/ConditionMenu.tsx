"use client";

import { useId, useRef, useState } from "react";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { NOT_CONDITION } from "@/lib/mailings/doc";
import type { MailingChoice } from "@/lib/mailings/fields";
import ChoiceGroups, { ChoiceGroup, LoneChoice } from "../ui/ChoiceGroups";
import Choices from "../ui/Choices";
import { menuFittedClass } from "../ui/Menu";
import { menuRow } from "../ui/MenuSelect";
import NotIcon from "../ui/NotIcon";
import styles from "./ConditionMenu.module.css";
import { partButton } from "./PartBox";
import { mailingsCopy } from "./copy";

const copy = mailingsCopy.mailingEditor;

/**
 * "+ Only those who…", or "Everyone except…" (`not`): a button, in the look
 * of the box it makes (PartBox), whose menu, titled the same, offers who the
 * paragraph at the cursor is for, or isn't. It's one box, as a list's
 * "+ Filter" is (ui/ChoiceGroups): a row for each group of conditions. One
 * with a single choice, such as having an MP, is chosen from its row; any
 * other opens its choices under it, one group at a time, searchable where
 * there are many, such as events. Each says how many recipients it takes
 * in. Choosing one calls `choose` with its condition, marked NOT_CONDITION
 * for except. Pressing a row or a choice keeps the focus where it was, so a
 * letter being written keeps its cursor. Closed, it forgets which group was
 * open and what was typed.
 */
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
  // How many times it has closed: its groups are drawn afresh each time, none open and nothing typed.
  const [closes, setCloses] = useState(0);
  const menu = useRef<HTMLDivElement>(null);
  const groups = [...new Set(conditions.map((condition) => condition.group!))];
  const keep = (event: React.MouseEvent) => event.preventDefault();
  // How many a choice takes in, the way the switch is set.
  const takesIn = (condition: MailingChoice) =>
    not && recipients !== undefined ? recipients - condition.covers! : condition.covers!;
  const pick = (condition: MailingChoice) => {
    menu.current!.hidePopover();
    choose(`${not ? NOT_CONDITION : ""}${condition.id}`);
  };
  return (
    <>
      <button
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
        className={menuFittedClass}
        role="group"
        aria-label={title}
        style={{ positionAnchor: `--${id}` } as React.CSSProperties}
        onToggle={(event) => event.newState === "closed" && setCloses((n) => n + 1)}
      >
        <ChoiceGroups key={closes} heading={title}>
          {groups.map((group) => {
            const all = conditions.filter((condition) => condition.group === group);
            return all.length === 1 && !all[0].searchable ? (
              <LoneChoice
                key={group}
                label={all[0].label}
                detail={copy.covers(takesIn(all[0]))}
                onMouseDown={keep}
                onClick={() => pick(all[0])}
              />
            ) : (
              <ChoiceGroup key={group} name={id} label={group} detail={copy.choiceCount(all.length)} keepFocus>
                <Choices
                  options={all.map((condition) => ({ value: condition.id, label: condition.option! }))}
                  current={[]}
                  search={all.some((condition) => condition.searchable) ? staffVocabulary.filters.narrow : undefined}
                  row={(option) => {
                    const condition = all.find((one) => one.id === option.value)!;
                    return (
                      <button type="button" className={menuRow.row} onMouseDown={keep} onClick={() => pick(condition)}>
                        <span className={menuRow.head}>
                          <span className={styles.choice}>{option.label}</span>
                          <span className={menuRow.facts}>{copy.covers(takesIn(condition))}</span>
                        </span>
                      </button>
                    );
                  }}
                />
              </ChoiceGroup>
            );
          })}
        </ChoiceGroups>
      </div>
    </>
  );
}
