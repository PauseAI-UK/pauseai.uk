import Badge from "./Badge";
import StaffLink from "./StaffLink";
import styles from "./Tabs.module.css";

/**
 * A tab: its words, and with `badge`, a count after them in a pill, for a
 * tab set apart: orange, or grey with `badgeTone`, as the sidebar's count of
 * what waits for someone else is.
 */
export type Tab = { key: string; label: string; href: string; badge?: number; badgeTone?: "orange" | "grey" };

/**
 * The same row in the page, of buttons, not links: a choice of one of a
 * few, such as how a broadcast goes, the chosen one underlined.
 */
export function ButtonTabs<T extends string>({
  label,
  tabs,
  current,
  onChange,
}: {
  label: string;
  tabs: { key: T; label: string }[];
  current: T;
  onChange: (key: T) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className={styles.tabs}>
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          role="tab"
          aria-selected={tab.key === current}
          onClick={() => onChange(tab.key)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

/**
 * A row of links, one of which is chosen: views of one list, such as its
 * houses. The chosen one is underlined and marked as the page. It scrolls
 * sideways on a phone rather than wrapping.
 */
export default function Tabs({ label, tabs, current }: { label: string; tabs: Tab[]; current: string }) {
  return (
    <nav aria-label={label} className={styles.tabs}>
      {tabs.map((tab) => (
        <StaffLink key={tab.key} href={tab.href} aria-current={tab.key === current ? "page" : undefined}>
          {tab.label}
          {tab.badge !== undefined && (
            <span className={styles.badge}>
              <Badge tone={tab.badgeTone}>{tab.badge}</Badge>
            </span>
          )}
        </StaffLink>
      ))}
    </nav>
  );
}
