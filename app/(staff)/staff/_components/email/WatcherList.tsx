import type { NotificationCategory } from "@/lib/email/notification-kinds";
import type { WatchReason } from "@/lib/email/watchers";
import { staffMemberText } from "@/lib/staff-member";
import styles from "./Watching.module.css";
import { emailCopy } from "./copy";

/**
 * One staff member something goes to, and why: they watch it, they deal
 * with a category it's in, which `part` names, or with no why, it's about
 * their own Gmail.
 */
export type WatcherRow = { email: string; why: WatchReason | "deals with" | null; part?: NotificationCategory | null };

/**
 * Who something goes to, in a bubble: `heading`, then an address a line,
 * why at its right; `none` in place of both when it goes to no one in
 * particular. The Watch button's bubble, and a notification strip's.
 */
export default function WatcherList({
  watchers,
  heading,
  none,
}: {
  watchers: WatcherRow[];
  heading: string;
  none: string;
}) {
  return (
    <>
      <h2 className={styles.heading}>{watchers.length ? heading : none}</h2>
      {watchers.length > 0 && (
        <ul className={styles.list}>
          {watchers.map((watcher) => (
            <li key={watcher.email}>
              <span>{staffMemberText(watcher.email)}</span>
              <span className={styles.why}>
                {watcher.why === "deals with"
                  ? emailCopy.notificationStrips.whose.dealsWith(emailCopy.categories[watcher.part!])
                  : watcher.why
                    ? emailCopy.watching.why[watcher.why]
                    : emailCopy.notificationStrips.whose.ownGmail}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
