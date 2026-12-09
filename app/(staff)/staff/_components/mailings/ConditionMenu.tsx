"use client";

import { useId, useRef, useState } from "react";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { NOT_CONDITION } from "@/lib/mailings/doc";
import type { MailingChoice } from "@/lib/mailings/fields";
import ChoiceGroups, { ChoiceGroup, LoneChoice } from "../ui/ChoiceGroups";
import Choices, { ChoiceDetail } from "../ui/Choices";
import { menuFittedClass } from "../ui/Menu";
import { menuRow } from "../ui/MenuSelect";
import NotIcon from "../ui/NotIcon";
import styles from "./ConditionMenu.module.css";
import { partButton } from "./PartBox";
import { mailingsCopy } from "./copy";

const copy = mailingsCopy.mailingEditor;

/** Room kept over its button as the page scrolls up for the menu, in pixels: a bar's that stays at the window's top, as a writer's does, and a gap. */
const BAR_ROOM = 64;

/**
 * "+ Only those who…", or "Everyone except…" (`not`): a button, in the look
 * of the box it makes (PartBox), whose menu, titled the same, offers who the
 * paragraph at the cursor is for, or isn't. It's one box, as a list's
 * "+ Filter" is (ui/ChoiceGroups): a row for each group of conditions. One
 * with a single choice, such as having an MP, is chosen from its row; any
 * other opens its choices under it, one group at a time, searchable where
 * there are many, such as events, and each set in under the one it's
 * `under`, as an ask's are. Each says how many recipients it takes in.
 * Groups with a `parent`, such as the asks about a broadcast reader's MP,
 * are in its row, which opens to them, each a row set in under it. Its
 * `titles`, where all its groups are of one kind, say what kind: "Only those
 * we asked…".
 * Choosing one calls `choose` with its condition, marked NOT_CONDITION
 * for except. Pressing a row or a choice keeps the focus where it was, so a
 * letter being written keeps its cursor. Closed, it forgets which group was
 * open and what was typed.
 *
 * It's always under its button, and never moves as its groups open (ui/Menu's
 * fitted box). So as it opens, and as a group opens or closes, the page
 * scrolls up by the room it lacks under its button, until the button is
 * near the window's top or the page ends. Only with no more room to make
 * does it scroll inside.
 */
export default function ConditionMenu({
  not,
  conditions,
  titles = { only: copy.onlyTitle, except: copy.exceptTitle },
  recipients,
  choose,
}: {
  not: boolean;
  conditions: MailingChoice[];
  /** Its title, for Only and for Except. */
  titles?: { only: string; except: string };
  /** How many recipients there are, to say how many all but some is. */
  recipients?: number;
  choose: (condition: string) => void;
}) {
  const id = `${useId().replace(/:/g, "")}-${not ? "except" : "only"}`;
  const title = not ? titles.except : titles.only;
  // How many times it has closed: its groups are drawn afresh each time, none open and nothing typed.
  const [closes, setCloses] = useState(0);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // Shows the menu whole under its button, by scrolling the page up as far as leaves the button near the
  // window's top, then holds it to the room it has there. At once, as the page's bubbles scroll
  // (components/ui/Bubble). Only where the browser hangs it from its button: elsewhere it's in the middle of
  // the window (ui/Menu). The room is set here, in pixels, by where the button is and how much of the window
  // shows, as a browser may not work it out again once the page has scrolled (Firefox), leaving the menu as
  // short as the room was before.
  const fit = () => {
    if (!CSS.supports("position-area", "bottom")) return;
    const box = menu.current!;
    const style = getComputedStyle(box);
    const gaps = 2 * parseFloat(style.marginTop);
    // How tall it is with all its choices showing, whatever it's held to.
    const whole = box.scrollHeight + 2 * parseFloat(style.borderTopWidth);
    const place = () => button.current!.getBoundingClientRect();
    // As much of the window as shows. On a phone, a page wider than the screen anywhere has a window wider and
    // taller than what shows, and the browser places the menu in that.
    const seen = window.visualViewport!;
    const lack = whole + gaps - (seen.height - place().bottom);
    const spare = place().top - BAR_ROOM;
    if (lack > 0 && spare > 0) window.scrollBy({ top: Math.min(lack, spare), behavior: "instant" });
    box.style.maxHeight = `${seen.height - place().bottom - gaps}px`;
    box.style.maxWidth = `${seen.width - place().left - gaps}px`;
  };
  // Its rows: each group, or the row a group is in, once, in the order they come.
  const rows = [...new Set(conditions.map((condition) => condition.parent ?? condition.group!))];
  const keep = (event: React.MouseEvent) => event.preventDefault();
  // How many a choice takes in, the way the switch is set: for Except, those it's said of who don't meet it.
  const takesIn = (condition: MailingChoice) =>
    not && recipients !== undefined ? (condition.among ?? recipients) - condition.covers! : condition.covers!;
  const pick = (condition: MailingChoice) => {
    menu.current!.hidePopover();
    choose(`${not ? NOT_CONDITION : ""}${condition.id}`);
  };
  // A group's row, among others named `name`: its one choice, or opening to its choices.
  const groupRow = (group: string, name: string) => {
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
      <ChoiceGroup key={group} name={name} label={group} detail={copy.choiceCount(all.length)} keepFocus onToggle={fit}>
        <Choices
          options={all.map((condition) => ({
            value: condition.id,
            label: condition.option!,
            detail: condition.optionDetail,
            under: condition.under,
          }))}
          current={[]}
          search={all.some((condition) => condition.searchable) ? staffVocabulary.filters.narrow : undefined}
          row={(option) => {
            const condition = all.find((one) => one.id === option.value)!;
            return (
              <button type="button" onMouseDown={keep} onClick={() => pick(condition)}>
                <span className={menuRow.head}>
                  <span className={styles.choice}>
                    {option.label}
                    <ChoiceDetail detail={option.detail} />
                  </span>
                  <span className={menuRow.facts}>{copy.covers(takesIn(condition))}</span>
                </span>
              </button>
            );
          }}
        />
      </ChoiceGroup>
    );
  };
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
        className={menuFittedClass}
        role="group"
        aria-label={title}
        style={{ positionAnchor: `--${id}` } as React.CSSProperties}
        onToggle={(event) => {
          // A group's opening and closing comes here too, as React hands a toggle on to what's around it.
          if (event.target !== event.currentTarget) return;
          if (event.newState === "open") fit();
          else setCloses((n) => n + 1);
        }}
      >
        <ChoiceGroups key={closes} heading={title}>
          {rows.map((row) => {
            const inRow = conditions.filter((condition) => condition.parent === row);
            if (inRow.length === 0) return groupRow(row, id);
            const groups = [...new Set(inRow.map((condition) => condition.group!))];
            return (
              <ChoiceGroup
                key={row}
                name={id}
                label={row}
                detail={copy.choiceCount(groups.length)}
                keepFocus
                onToggle={fit}
              >
                <ChoiceGroups within>{groups.map((group) => groupRow(group, `${id}-in`))}</ChoiceGroups>
              </ChoiceGroup>
            );
          })}
        </ChoiceGroups>
      </div>
    </>
  );
}
