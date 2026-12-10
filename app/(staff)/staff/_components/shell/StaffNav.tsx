"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useRef, type ReactNode } from "react";
import { useOrganisation } from "@/components/layout/Organisation";
import { useFormLeaving } from "@/components/ui/useLeaving";
import type { Permission } from "@/lib/accounts/permissions";
import type { NotificationPart, Waiting } from "@/lib/email/notification-kinds";
import { sectionsFor, staffPartAt, type StaffPartId } from "@/lib/staff-sections";
import NavIcon from "./NavIcon";
import Badge from "../ui/Badge";
import NavFold from "../ui/NavFold";
import StaffLink from "../ui/StaffLink";
import styles from "./StaffNav.module.css";
import { Tip } from "@/components/ui/Bubble";
import StaffMember from "../ui/StaffMember";
import { staffNameOf } from "@/lib/organisation-names";
import { staffMemberText } from "@/lib/staff-member";
import { staffVocabulary } from "@/lib/staff-vocabulary";
import { accountsCopy } from "../accounts/copy";
import { shellCopy } from "./copy";

/** What the navigation can mark as current: the home page, your own page, or a part. */
export type StaffPage = "home" | "me" | StaffPartId;

/** Your own page: your Gmail and your sessions. */
const ME_PATH = "/staff/me";

/** What the navigation marks at `path`: the home page, your own page, or the part it's in. */
export function staffPageAt(path: string): StaffPage | undefined {
  if (path === "/staff") return "home";
  if (path === ME_PATH) return "me";
  return staffPartAt(path)?.id;
}

type Props = {
  /** Who's logged in. Without it, on the login page, just the title. */
  email?: string;
  /** Their permissions, which decide the pages they see. */
  permissions?: Permission[];
  /** The page to mark, as the component gallery shows it; otherwise the one the URL is (staffPageAt). */
  current?: StaffPage;
  /** The parts they first saw in the last few days, which show as new. */
  fresh?: StaffPartId[];
  /** How many notifications wait in each part with any, and on your own page: theirs, and others'. */
  waiting?: Partial<Record<NotificationPart, Waiting>>;
};

/**
 * How many notifications wait on a page: theirs in orange, then everyone
 * else's in grey, as "+2" after theirs or the number alone.
 */
function WaitingCounts({ waiting: { yours, others } }: { waiting: Waiting }) {
  const words = shellCopy.nav.waiting;
  return (
    <span className={styles.waiting}>
      {yours > 0 && <Badge label={words.yours(yours)}>{yours}</Badge>}
      {others > 0 && (
        <Badge tone="grey" label={words.others(others)}>
          {yours > 0 ? `+${others}` : others}
        </Badge>
      )}
    </span>
  );
}

/**
 * The staff interface's navigation: a sidebar with Home, then the pages in
 * sections, the current one marked but still a link, so it's the way back from a page
 * under it; who's logged in and the way out; on a phone, a bar with the
 * current page's name opening the same as a dropdown. Who's logged in is a
 * link to their own page, of their Gmail and sessions. Each page has its
 * icon beside its name. On wider screens, a button on its edge by the title folds the
 * sidebar to a rail of the icons, the sections a rule apart, each page's
 * name showing beside its icon on hover. Under Log out, with
 * more than one session open, a faint link to them. Each page shows
 * only to those with its permission (lib/staff-sections.ts); one they first
 * saw in the last few days has a "new" tag, a dot on the folded rail. Beside
 * a page with notifications waiting, how many (WaitingCounts), and in the
 * phone's bar, how many are theirs. The organisation's mark and name at the top
 * (its `staffTitle`, lib/organisations.ts) are the way to the home page. It's drawn once, by the signed-in pages' layout, and
 * stays as they change, marking the page the URL is; the phone's dropdown
 * closes when it does.
 */
export default function StaffNav({ email, permissions = [], current: shown, fresh = [], waiting = {} }: Props) {
  const path = usePathname();
  const current = shown ?? staffPageAt(path);
  const organisation = useOrganisation();
  const { name, staffTitle } = organisation;
  const label = staffVocabulary.siteTitle(staffNameOf(organisation));
  // The organisation's mark and its name, or a picture of its name, then "Staff": the way home, except at home.
  const mark =
    "wordmark" in staffTitle ? (
      <>
        <Image {...staffTitle.wordmark} alt={name} className={styles.wordmark} priority />
        <Image {...staffTitle.mark} alt={name} className={`${styles.mark} ${styles.folded}`} priority />
        <span className={`${styles.name} ${styles.beside}`}>{staffVocabulary.staff}</span>
      </>
    ) : (
      <>
        <Image {...staffTitle.mark} alt="" className={styles.mark} priority />
        <span className={styles.name}>{label}</span>
      </>
    );
  const title =
    current === "home" ? (
      <span className={styles.title}>{mark}</span>
    ) : (
      <StaffLink href="/staff" className={styles.title}>
        {mark}
      </StaffLink>
    );
  if (!email) return <div className={styles.bar}>{title}</div>;

  // Home first, on its own, then the sections.
  const home = (
    <section className={styles.group}>
      <ul>
        <li>
          <StaffLink href="/staff" className={styles.page} aria-current={current === "home" ? "page" : undefined}>
            <NavIcon id="home" />
            <span className={styles.label}>{shellCopy.nav.home}</span>
          </StaffLink>
        </li>
      </ul>
    </section>
  );
  const sections = sectionsFor(permissions);
  // How many of those on the pages they see are theirs, for the phone's bar.
  const yours = [...sections.flatMap((section) => section.parts.map((part) => part.id)), "me" as const].reduce(
    (sum, page) => sum + (waiting[page]?.yours ?? 0),
    0,
  );
  const groups = sections.map((section) => (
    <section key={section.id} className={styles.group}>
      <h2>{shellCopy.nav.sections[section.id]}</h2>
      <ul>
        {section.parts.map((part) => (
          <li key={part.id}>
            <StaffLink href={part.href} className={styles.page} aria-current={part.id === current ? "page" : undefined}>
              <NavIcon id={part.id} />
              <span className={styles.label}>
                {shellCopy.nav.parts[part.id]}
                {fresh.includes(part.id) && (
                  <span className={styles.new} data-beside="lowercase">
                    {shellCopy.nav.newTag}
                  </span>
                )}
                {waiting[part.id] && <WaitingCounts waiting={waiting[part.id]!} />}
              </span>
              {fresh.includes(part.id) && <span className={styles.newDot} aria-hidden="true" />}
            </StaffLink>
          </li>
        ))}
      </ul>
    </section>
  ));
  // Your address with an @, as a page under its own heading; in the sidebar on one line, cut short if it's long, the whole address on hover while it is.
  const profile = (
    <section className={styles.group}>
      <h2>{shellCopy.nav.sections.profile}</h2>
      <ul>
        <li>
          {/* The whole of the address in its tip, while it's cut short. */}
          <Tip words={staffMemberText(email)} cut={`.${styles.label}`}>
            <StaffLink
              href={ME_PATH}
              className={`${styles.page} ${styles.address}`}
              aria-current={current === "me" ? "page" : undefined}
            >
              <NavIcon id="me" />
              <span className={styles.label}>
                <StaffMember email={email} whole />
              </span>
              {/* After the address, so the count always shows. */}
              {waiting.me && <WaitingCounts waiting={waiting.me} />}
            </StaffLink>
          </Tip>
        </li>
      </ul>
    </section>
  );
  return (
    <nav className={styles.nav} aria-label={label}>
      {title}
      {/* On wider screens, on the sidebar's edge, level with the title. */}
      <NavFold />
      {/* Wider screens: the groups down the side, then who's logged in and the way out. */}
      <div className={styles.sidebar}>
        {home}
        {groups}
        <div className={styles.foot}>
          {profile}
          <LogOut className={styles.page}>
            <NavIcon id="logout" />
            <span className={styles.label}>{shellCopy.nav.logout}</span>
          </LogOut>
        </div>
      </div>
      {/* A phone: a dropdown at the right of the bar, the current page with an arrow. */}
      <details key={path} className={styles.menu}>
        <summary>
          {current &&
            (current === "me"
              ? accountsCopy.me.title
              : current === "home"
                ? shellCopy.nav.home
                : shellCopy.nav.parts[current])}
          {yours > 0 && <WaitingCounts waiting={{ yours, others: 0 }} />}
        </summary>
        <div>
          {home}
          {groups}
          {profile}
          <LogOut className={styles.linkButton}>{shellCopy.nav.logout}</LogOut>
        </div>
      </details>
    </nav>
  );
}

/**
 * Log out, posting to the logout route: marked data-pending from its press
 * until the login page comes, as a link in the navigation is, for the line
 * along the top (StaffPage) if it takes a while.
 */
function LogOut({ className, children }: { className: string; children: ReactNode }) {
  const button = useRef<HTMLButtonElement>(null);
  const leaving = useFormLeaving(button);
  return (
    <form method="post" action="/staff/api/logout">
      <button ref={button} type="submit" className={className} data-pending={leaving || undefined}>
        {children}
      </button>
    </form>
  );
}
