// The site's header, footer and banners (components/layout/).
import Brand from "@/components/layout/Brand";
import CookieConsent, { CookieSettingsLink } from "@/components/layout/CookieConsent";
import ErrorReporter from "@/components/layout/ErrorReporter";
import FrameOnce from "@/components/layout/FrameOnce";
import Footer from "@/components/layout/Footer";
import FooterQr from "@/components/layout/FooterQr";
import FooterYear from "@/components/layout/FooterYear";
import JsonLd from "@/components/layout/JsonLd";
import TagManagerNoscript from "@/components/layout/TagManagerNoscript";
import Nav from "@/components/layout/Nav";
import NoAnalytics from "@/components/layout/NoAnalytics";
import NotFoundMain from "@/components/layout/NotFoundMain";
import { OrganisationProvider } from "@/components/layout/Organisation";
import SiteChrome from "@/components/layout/SiteChrome";
import SiteFrame from "@/components/layout/SiteFrame";
import StaffShell, { OrganisationPages } from "@/components/layout/StaffShell";
import { groups } from "@/lib/content/pauseai-uk/groups";
import { PAUSEAI_UK_ORGANISATION, TREATY_ORGANISATION } from "@/lib/organisations";
import type { Group } from "../_components/types";
import { ErrorMainExample, OrganisationName } from "./layout.client";
import styles from "../_components/Gallery.module.css";

// A group with its own logo, and one without.
const WITH_LOGO = groups.find((group) => group.logo)!;
const WITHOUT_LOGO = groups.find((group) => !group.logo)!;

export const layout: Group = {
  id: "layout",
  title: "The header, footer and banners",
  examples: [
    {
      name: "Nav",
      file: "components/layout/Nav.tsx",
      variants: [{ label: "The site's header", render: () => <Nav /> }],
    },
    {
      name: "Brand",
      file: "components/layout/Brand.tsx",
      variants: [
        {
          label: "The logo, as a link home",
          render: () => (
            <div className="container">
              <Brand home />
            </div>
          ),
        },
        {
          label: "The logo, plain, as in the footer",
          render: () => (
            <div className="container">
              <Brand />
            </div>
          ),
        },
        {
          label: "A group's own logo",
          render: () => (
            <div className="container">
              <Brand home group={WITH_LOGO} />
            </div>
          ),
        },
        {
          label: "A group without a logo: the pause symbol and its name",
          render: () => (
            <div className="container">
              <Brand home group={WITHOUT_LOGO} />
            </div>
          ),
        },
      ],
    },
    {
      name: "FrameOnce",
      file: "components/layout/FrameOnce.tsx",
      variants: [
        {
          label: "A frame inside a frame: drawn once",
          render: () => (
            <FrameOnce header={<p className="container">Header</p>} footer={<p className="container">Footer</p>}>
              <FrameOnce header={<p className="container">A second header</p>} footer={<p>A second footer</p>}>
                <p className="container">The page</p>
              </FrameOnce>
            </FrameOnce>
          ),
        },
      ],
    },
    {
      name: "SiteFrame",
      file: "components/layout/SiteFrame.tsx",
      variants: [
        {
          label: "A 404 inside a section's frame: one header, one footer",
          render: () => (
            <CookieConsent analytics={false}>
              <SiteFrame>
                <SiteFrame>
                  <NotFoundMain as="div" />
                </SiteFrame>
              </SiteFrame>
            </CookieConsent>
          ),
        },
      ],
    },
    {
      name: "NotFoundMain",
      file: "components/layout/NotFoundMain.tsx",
      variants: [{ label: "A 404, between the site's header and footer", render: () => <NotFoundMain as="div" /> }],
    },
    {
      name: "ErrorMain",
      file: "components/layout/ErrorMain.tsx",
      variants: [
        {
          label: "In place of a page that threw, between the site's header and footer",
          render: () => <ErrorMainExample />,
        },
      ],
    },
    {
      name: "Footer",
      file: "components/layout/Footer.tsx",
      variants: [
        {
          label: "The site's footer",
          render: () => (
            <CookieConsent analytics={false}>
              <Footer />
            </CookieConsent>
          ),
        },
      ],
    },
    {
      name: "FooterQr",
      file: "components/layout/FooterQr.tsx",
      variants: [
        {
          label: "The footer's QR code button",
          render: () => (
            <div className="container">
              <FooterQr />
            </div>
          ),
        },
      ],
    },
    {
      name: "FooterYear",
      file: "components/layout/FooterYear.tsx",
      variants: [
        {
          label: "Renders nothing visible: fills in the footer's year",
          render: () => (
            <>
              <FooterYear />
              <p className={styles.note}>Writes this year into the footer&rsquo;s copyright line.</p>
            </>
          ),
        },
      ],
    },
    {
      name: "CookieConsent",
      file: "components/layout/CookieConsent.tsx",
      variants: [
        {
          label: "Renders nothing visible of its own: around the cookie settings link",
          render: () => (
            <div className="container">
              <CookieConsent analytics={false}>
                <CookieSettingsLink />
              </CookieConsent>
              <p className={styles.note}>
                The link opens the consent banner only where the page has analytics, which the gallery doesn&rsquo;t.
              </p>
            </div>
          ),
        },
      ],
    },
    {
      name: "CookieSettingsLink",
      file: "components/layout/CookieConsent.tsx",
      variants: [
        {
          label: "The footer's link to the cookie banner",
          render: () => (
            <div className="container">
              <CookieConsent analytics={false}>
                <CookieSettingsLink />
              </CookieConsent>
            </div>
          ),
        },
      ],
    },
    {
      name: "NoAnalytics",
      file: "components/layout/NoAnalytics.tsx",
      variants: [
        {
          label: "Renders nothing visible: turns analytics off for the page",
          render: () => (
            <>
              <NoAnalytics />
              <p className={styles.note}>Marks the page as having no analytics, so none load.</p>
            </>
          ),
        },
      ],
    },
    {
      name: "OrganisationProvider",
      file: "components/layout/Organisation.tsx",
      variants: [
        {
          label: "Renders nothing visible: says whose pages these are, here AI Treaty Now's",
          render: () => (
            <OrganisationProvider organisation={TREATY_ORGANISATION}>
              <p className={styles.note}>
                A component inside it is on the pages of <OrganisationName />.
              </p>
            </OrganisationProvider>
          ),
        },
        {
          label: "Outside one: PauseAI UK's",
          render: () => (
            <p className={styles.note}>
              A component outside one is on the pages of <OrganisationName />.
            </p>
          ),
        },
      ],
    },
    {
      name: "OrganisationPages",
      file: "components/layout/StaffShell.tsx",
      variants: [
        {
          label: "AI Treaty Now's staff pages: its accent on a link and a button's ring, and its name",
          render: () => (
            <OrganisationPages organisation={TREATY_ORGANISATION}>
              <p className={styles.note}>
                <a href="#accent">A link in the accent</a> on the staff pages of <OrganisationName />.
              </p>
            </OrganisationPages>
          ),
        },
        {
          label: "PauseAI UK's",
          render: () => (
            <OrganisationPages organisation={PAUSEAI_UK_ORGANISATION}>
              <p className={styles.note}>
                <a href="#accent">A link in the accent</a> on the staff pages of <OrganisationName />.
              </p>
            </OrganisationPages>
          ),
        },
      ],
    },
    {
      name: "StaffShell",
      file: "components/layout/StaffShell.tsx",
      variants: [
        {
          label: "Renders nothing visible of its own: around every staff page of an organisation",
          render: () => (
            <StaffShell organisation={TREATY_ORGANISATION} analytics={false}>
              <p className={styles.note}>
                Turns analytics off, and names the organisation around its staff pages, here those of{" "}
                <OrganisationName />, which has no cookie consent.
              </p>
            </StaffShell>
          ),
        },
      ],
    },
    {
      name: "SiteChrome",
      file: "components/layout/SiteChrome.tsx",
      variants: [
        {
          label: "Renders nothing visible of its own: around every PauseAI UK page",
          render: () => (
            <SiteChrome analytics={false}>
              <p className={styles.note}>
                Adds PauseAI UK&rsquo;s details for search engines, the cookie consent and Tag Manager&rsquo;s fallback
                where the page has analytics, which the gallery doesn&rsquo;t, and the footer&rsquo;s year.
              </p>
            </SiteChrome>
          ),
        },
      ],
    },
    {
      name: "TagManagerNoscript",
      file: "components/layout/TagManagerNoscript.tsx",
      variants: [
        {
          label: "Renders nothing visible: Tag Manager's frame for browsers without JavaScript",
          render: () => (
            <>
              <TagManagerNoscript analytics />
              <p className={styles.note}>
                On the live site only, inside a noscript, so a browser running scripts ignores it.
              </p>
            </>
          ),
        },
      ],
    },
    {
      name: "JsonLd",
      file: "components/layout/JsonLd.tsx",
      variants: [
        {
          label: "Renders nothing visible: adds an event's JSON-LD",
          render: () => (
            <>
              <JsonLd data={{ "@context": "https://schema.org", "@type": "Event", name: "An example event" }} />
              <p className={styles.note}>Adds structured data for search engines to the page.</p>
            </>
          ),
        },
      ],
    },
    {
      name: "ErrorReporter",
      file: "components/layout/ErrorReporter.tsx",
      variants: [
        {
          label: "Renders nothing visible: tells the site of errors in the browser",
          render: () => (
            <>
              <ErrorReporter />
              <p className={styles.note}>
                Listens for what the page&rsquo;s own scripts throw that no error page catches, and posts it to the
                site.
              </p>
            </>
          ),
        },
      ],
    },
  ],
};
