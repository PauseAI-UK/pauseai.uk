"use client";

import { useId, useState } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import Bubble from "@/components/ui/Bubble";
import { Checkbox } from "@/components/ui/Controls";
import { SubmitButton } from "@/components/ui/SubmitButton";
import Table from "@/components/ui/Table";
import { Muted } from "@/components/ui/Text";
import { DEALS_WITH, type DealsWith, kindsIn } from "@/lib/accounts/deals-with";
import { NOTIFICATION_PARTS, type NotificationPartId } from "@/lib/notifications/kinds";
import type { FormResult } from "@/lib/form-result";
import { hasPart } from "@/lib/organisations";
import { staffMemberText } from "@/lib/staff-member";
import { sectionOf, STAFF_SECTIONS, type StaffSectionId } from "@/lib/staff-sections";
import { Card } from "../ui/Grid";
import { helpButtonClass } from "@/components/ui/HelpButton";
import IconText from "../ui/IconText";
import { Refusal, ResultForm } from "../ui/ResultForm";
import { notificationsCopy } from "../notifications/copy";
import { shellCopy } from "../shell/copy";
import styles from "./NotificationsCard.module.css";
import { accountsCopy } from "./copy";

type Props = {
  /** The parts with notifications their permissions let them open. */
  allowed: NotificationPartId[];
  /** The sections they can open as a whole, each with an All of its own on its heading. */
  sections: StaffSectionId[];
  /** The sections and parts they chose All for. */
  dealsWith: DealsWith[];
  /** Everyone else on All for each part. */
  others: Record<NotificationPartId, string[]>;
  /** The parts they asked not to be emailed about. */
  notEmailed: NotificationPartId[];
  /** The address of the staff member whose card it is, for an admin; none for your own. */
  of?: string;
  save: Action;
};

/**
 * Saves the card: done, or refused, as the account has gone since the page
 * loaded, or it would leave a part with nobody on All.
 */
type Action = (form: FormData) => Promise<FormResult<"gone" | "last">>;

/** A part's name, with an "i" after it that opens a list of the kinds of notification in it. */
function PartName({ part }: { part: NotificationPartId }) {
  const id = `part-${useId()}`;
  const name = shellCopy.nav.parts[part];
  const copy = accountsCopy.notifications;
  return (
    <IconText
      after
      icon={
        <Bubble id={id} label="i" trigger={helpButtonClass()} name={copy.kindsName(name)} className={styles.bubble}>
          <strong>{copy.kindsHeading(name)}</strong>
          <ul className={styles.kinds}>
            {kindsIn(part).map((kind) => (
              <li key={kind}>{notificationsCopy.kinds[kind as keyof typeof notificationsCopy.kinds]}</li>
            ))}
          </ul>
        </Bubble>
      }
    >
      {name}
    </IconText>
  );
}

/**
 * Someone's notifications, a card two-thirds of the grid wide: what it
 * means, then a table laid out like the sidebar, a heading for each
 * section and under it a row for each of its parts with notifications, its
 * name with an "i" after it that lists what's in it (PartName). Each row
 * has a tick for All, for every notification in the part, without which
 * they're notified only about what they watch; a tick for whether it's
 * emailed to them; and who else is on All for it, under the part's name
 * on a phone. A section they can open as a whole has a tick for All on its
 * heading too, for every part in it, a part added later too; while it's
 * ticked, its parts' All show ticked and can't be changed, and each keeps
 * its own choice for when it's unticked. Save, off till something differs
 * from what's saved, sends "part:<id>" for each section and part on All,
 * and "email:<id>" for each part emailed.
 *
 * On your own page (no `of`), its rows are the parts you can open. On a
 * staff member's page, for an admin, every part with notifications has a
 * row, its ticks off for those their permissions don't open, and the form
 * sends their address as "email".
 */
export default function NotificationsCard(props: Props) {
  // Starts afresh whenever what's saved changes, as when a permission taken takes them off All.
  return <Choices key={JSON.stringify([props.dealsWith, props.notEmailed])} {...props} />;
}

/** The card itself, its choices starting from what's saved. */
function Choices({ allowed, sections: whole, dealsWith, others, notEmailed, of, save }: Props) {
  const copy = accountsCopy.notifications;
  const [all, setAll] = useState(dealsWith);
  const [quiet, setQuiet] = useState(notEmailed);
  const organisation = useOrganisation();
  // An admin sees every part the organisation has; anyone else, those they can open.
  const parts = of ? NOTIFICATION_PARTS.filter((part) => hasPart(organisation, part)) : allowed;
  const changed =
    DEALS_WITH.some((choice) => all.includes(choice) !== dealsWith.includes(choice)) ||
    parts.some((part) => quiet.includes(part) !== notEmailed.includes(part));
  /** `list` with `one` in it or out of it, in `order`. */
  const toggled = <Choice extends DealsWith>(list: Choice[], one: Choice, on: boolean, order: readonly Choice[]) =>
    order.filter((each) => (each === one ? on : list.includes(each)));
  /** Whether `section`'s own All is ticked, so its parts' are set by it. */
  const allOf = (section: StaffSectionId) => whole.includes(section) && all.includes(section);
  const send = (form: FormData) => {
    for (const choice of all) form.set(`part:${choice}`, "on");
    if (of) form.set("email", of);
    for (const part of allowed.filter((one) => !quiet.includes(one))) form.set(`email:${part}`, "on");
    return save(form);
  };
  const whoElse = (part: NotificationPartId) =>
    others[part].length ? others[part].map(staffMemberText).join(", ") : copy.nobodyElse;
  const sections = STAFF_SECTIONS.map((section) => ({
    section,
    rows: parts.filter((part) => sectionOf(part) === section),
  })).filter(({ rows }) => rows.length > 0);
  return (
    <Card span={4} title={copy.title} id="notifications">
      <p className={styles.intro}>{(of ? copy.introFor : copy.intro)(organisation.accentName)}</p>
      <ResultForm
        action={send}
        says={{ gone: accountsCopy.account.gone, last: accountsCopy.accounts.lastOnAll }}
        atTop={["gone"]}
        className={styles.form}
      >
        <Table align="middle">
          <thead>
            <tr>
              <th className={styles.tick}>
                <span className={styles.hidden}>{copy.columns.part}</span>
              </th>
              <th>{copy.columns.all}</th>
              <th>{copy.columns.email}</th>
              <th className={styles.wide}>{copy.columns.whoElse}</th>
            </tr>
          </thead>
          {sections.map(({ section, rows }) => (
            <tbody key={section}>
              <tr className={styles.sectionRow}>
                <th scope="rowgroup" className={styles.sectionName}>
                  {shellCopy.nav.sections[section]}
                </th>
                <td className={styles.tick}>
                  {whole.includes(section) && (
                    <Checkbox
                      checked={all.includes(section)}
                      onChange={(on) => setAll(toggled(all, section, on, DEALS_WITH))}
                    >
                      <span className={styles.hidden}>{copy.sectionLabel(shellCopy.nav.sections[section])}</span>
                    </Checkbox>
                  )}
                </td>
                <td />
                <td className={styles.wide} />
              </tr>
              {rows.map((part) => {
                const name = shellCopy.nav.parts[part];
                return (
                  <tr key={part}>
                    <td className={styles.name}>
                      <div>
                        <PartName part={part} />
                      </div>
                      <div className={`${styles.note} ${styles.narrow}`}>{whoElse(part)}</div>
                    </td>
                    <td className={styles.tick}>
                      <Checkbox
                        checked={allOf(section) || all.includes(part)}
                        disabled={allOf(section) || !allowed.includes(part)}
                        onChange={(on) => setAll(toggled(all, part, on, DEALS_WITH))}
                      >
                        <span className={styles.hidden}>{copy.label(name)}</span>
                      </Checkbox>
                    </td>
                    <td className={styles.tick}>
                      <Checkbox
                        checked={!quiet.includes(part)}
                        disabled={!allowed.includes(part)}
                        onChange={(on) => setQuiet(toggled(quiet, part, !on, NOTIFICATION_PARTS))}
                      >
                        <span className={styles.hidden}>{of ? copy.emailLabelFor(name) : copy.emailLabel(name)}</span>
                      </Checkbox>
                    </td>
                    <td className={styles.wide}>
                      <Muted>{whoElse(part)}</Muted>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </Table>
        <SubmitButton variant="primary" size="small" fit disabled={!changed}>
          {accountsCopy.accounts.save}
        </SubmitButton>
        <Refusal />
      </ResultForm>
    </Card>
  );
}
