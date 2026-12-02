"use client";

import { useId, useState } from "react";
import Bubble from "@/components/ui/Bubble";
import { Checkbox, Segmented } from "@/components/ui/Controls";
import { SubmitButton } from "@/components/ui/SubmitButton";
import Table from "@/components/ui/Table";
import { Muted } from "@/components/ui/Text";
import { CATEGORIES_WITH_OWN, kindsIn } from "@/lib/accounts/deals-with";
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from "@/lib/email/notification-kinds";
import type { FormResult } from "@/lib/form-result";
import { staffMemberText } from "@/lib/staff-member";
import { Card } from "../ui/Grid";
import { helpButtonClass } from "../ui/HelpButton";
import IconText from "../ui/IconText";
import { Refusal, ResultForm } from "../ui/ResultForm";
import { emailCopy } from "../email/copy";
import styles from "./NotificationsCard.module.css";
import { accountsCopy } from "./copy";

type Props = {
  /** The categories their permissions let them be notified about all of. */
  allowed: NotificationCategory[];
  /** The categories they're notified about all of. */
  dealsWith: NotificationCategory[];
  /** Everyone else notified about all of each category. */
  others: Record<NotificationCategory, string[]>;
  /** The categories they asked not to be emailed about. */
  notEmailed: NotificationCategory[];
  /** The address of the staff member whose card it is, for an admin; none for your own. */
  of?: string;
  save: Action;
};

/**
 * Saves the card: done, or refused, as the account has gone since the page
 * loaded, or it would leave a category with nobody on All.
 */
type Action = (form: FormData) => Promise<FormResult<"gone" | "last">>;

/** A part's name, with an "i" after it that opens a list of the kinds of notification in it. */
function PartName({ category }: { category: NotificationCategory }) {
  const id = `part-${useId()}`;
  const name = emailCopy.categories[category];
  const copy = accountsCopy.notifications;
  return (
    <IconText
      after
      icon={
        <Bubble id={id} label="i" trigger={helpButtonClass()} name={copy.kindsName(name)} className={styles.bubble}>
          <strong>{copy.kindsHeading(name)}</strong>
          <ul className={styles.kinds}>
            {kindsIn(category).map((kind) => (
              <li key={kind}>{emailCopy.kinds[kind as keyof typeof emailCopy.kinds]}</li>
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
 * means, then a table with a row for each category of notification, its
 * name with an "i" after it that lists what's in it (PartName). Each
 * row says whether they're notified about only their own of it (about
 * mailings, campaigns and broadcasts they watch; none, in a
 * category with nothing that can be) or all of it; who else gets all of
 * it; and whether it's emailed to them. On a phone, who else gets all is
 * under the category instead, and the choices fit, on a line of their own,
 * under the category and its email tick. Save, off till something differs
 * from what's saved, sends "category:<name>" for each of all of which
 * they're notified, and "email:<name>" for each emailed.
 *
 * On your own page (no `of`), its rows are the categories your permissions
 * allow. On a staff member's page, for an admin, every category has a row,
 * All off for those their permissions don't allow;
 * whether it's emailed is said, not chosen, as that's theirs to choose; and
 * the form sends their address as "email".
 */
export default function NotificationsCard(props: Props) {
  // Starts afresh whenever what's saved changes, as when a permission taken takes them off All.
  return <Choices key={JSON.stringify([props.dealsWith, props.notEmailed])} {...props} />;
}

/** The card itself, its choices starting from what's saved. */
function Choices({ allowed, dealsWith, others, notEmailed, of, save }: Props) {
  const copy = accountsCopy.notifications;
  const [all, setAll] = useState(dealsWith);
  const [quiet, setQuiet] = useState(notEmailed);
  const categories = of ? NOTIFICATION_CATEGORIES : allowed;
  const changed = categories.some(
    (category) =>
      all.includes(category) !== dealsWith.includes(category) ||
      quiet.includes(category) !== notEmailed.includes(category),
  );
  /** `list` with `category` in it or out of it, in the categories' order. */
  const toggled = (list: NotificationCategory[], category: NotificationCategory, on: boolean) =>
    NOTIFICATION_CATEGORIES.filter((one) => (one === category ? on : list.includes(one)));
  const send = (form: FormData) => {
    for (const category of all) form.set(`category:${category}`, "on");
    if (of) form.set("email", of);
    else for (const category of categories.filter((one) => !quiet.includes(one))) form.set(`email:${category}`, "on");
    return save(form);
  };
  const whoElse = (category: NotificationCategory) =>
    others[category].length ? others[category].map(staffMemberText).join(", ") : copy.nobodyElse;
  return (
    <Card span={4} title={copy.title} id="notifications">
      <p className={styles.intro}>{of ? copy.introFor : copy.intro}</p>
      <ResultForm
        action={send}
        says={{ gone: accountsCopy.account.gone, last: accountsCopy.accounts.lastOnAll }}
        atTop={["gone"]}
        className={styles.form}
      >
        <Table align="middle">
          <thead className={styles.wide}>
            <tr>
              <th>{copy.columns.category}</th>
              <th>{copy.columns.notified}</th>
              <th className={styles.wide}>{copy.columns.whoElse}</th>
              <th>{copy.columns.email}</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((category) => {
              const name = emailCopy.categories[category];
              return (
                <tr key={category} className={styles.row}>
                  <td className={styles.name}>
                    <div>
                      <PartName category={category} />
                    </div>
                    <div className={`${styles.note} ${styles.narrow}`}>{whoElse(category)}</div>
                  </td>
                  <td className={styles.choices}>
                    <div className={styles.choice}>
                      <Segmented
                        label={copy.label(name)}
                        options={[
                          {
                            value: false,
                            label: CATEGORIES_WITH_OWN.includes(category) ? copy.choices.own : copy.choices.none,
                          },
                          { value: true, label: copy.choices.all, disabled: !allowed.includes(category) },
                        ]}
                        value={all.includes(category)}
                        onChange={(on) => setAll(toggled(all, category, on))}
                      />
                    </div>
                  </td>
                  <td className={styles.wide}>
                    <Muted>{whoElse(category)}</Muted>
                  </td>
                  <td className={styles.email}>
                    {of ? (
                      quiet.includes(category) ? (
                        copy.notEmailed
                      ) : (
                        copy.emailed
                      )
                    ) : (
                      <Checkbox
                        checked={!quiet.includes(category)}
                        onChange={(on) => setQuiet(toggled(quiet, category, !on))}
                      >
                        <span className={styles.hidden}>{copy.emailLabel(name)}</span>
                        <span className={styles.narrow} aria-hidden>
                          {copy.columns.email}
                        </span>
                      </Checkbox>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        <SubmitButton variant="primary" size="small" fit disabled={!changed}>
          {accountsCopy.accounts.save}
        </SubmitButton>
        <Refusal />
      </ResultForm>
    </Card>
  );
}
