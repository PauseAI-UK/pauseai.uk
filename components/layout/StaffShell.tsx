import type { ReactNode } from "react";
import { asksCookieConsent, type Organisation } from "@/lib/organisations";
import NoAnalytics from "./NoAnalytics";
import { OrganisationProvider } from "./Organisation";
import SiteChrome from "./SiteChrome";
import styles from "./StaffShell.module.css";

type PagesProps = {
  organisation: Organisation;
  /** Whether the sidebar is folded, from its cookie (lib/staff-nav.ts). */
  fold?: "folded" | "open";
  children: ReactNode;
};

/**
 * An organisation's staff pages: in its accent (styles/tokens.css), and
 * told whose they are, for its name, its logo and its times
 * (useOrganisation()). The box lays nothing out itself.
 */
export function OrganisationPages({ organisation, fold, children }: PagesProps) {
  return (
    <OrganisationProvider organisation={organisation}>
      <div className={styles.staff} data-organisation={organisation.slug} data-staff-nav={fold}>
        {children}
      </div>
    </OrganisationProvider>
  );
}

/**
 * What's around every staff page: no analytics, and the organisation's
 * accent and name (OrganisationPages). Where its country has a site ask
 * before setting a cookie, the pages sit in what every public page of
 * PauseAI UK's has around it (SiteChrome), so the consent banner shows on
 * them too.
 */
export default function StaffShell({ analytics, ...pages }: PagesProps & { analytics: boolean }) {
  const inside = (
    <>
      <NoAnalytics />
      <OrganisationPages {...pages} />
    </>
  );
  return asksCookieConsent(pages.organisation) ? <SiteChrome analytics={analytics}>{inside}</SiteChrome> : inside;
}
