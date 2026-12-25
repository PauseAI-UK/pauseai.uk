import Link from "next/link";
import { site, whatsappJoinPath } from "@/lib/content/pauseai-uk/site";
import SocialIcon from "@/components/ui/SocialIcon";
import { CookieSettingsLink } from "./CookieConsent";
import Brand from "./Brand";
import FooterQr from "./FooterQr";
import styles from "./Footer.module.css";

export default function Footer() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.grid}`}>
        <div className={styles.brand}>
          <Brand />
          <div className={styles.social}>
            <a href={site.social.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
              <SocialIcon site="instagram" />
            </a>
            <a href={site.social.tiktok} target="_blank" rel="noreferrer" aria-label="TikTok">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z" />
              </svg>
            </a>
            <a href={site.social.x} target="_blank" rel="noreferrer" aria-label="X (Twitter)">
              <SocialIcon site="x" />
            </a>
            <a href={site.social.facebook} target="_blank" rel="noreferrer" aria-label="Facebook">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
              </svg>
            </a>
            <a href={site.social.youtube} target="_blank" rel="noreferrer" aria-label="YouTube">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
              </svg>
            </a>
            <a href={site.social.luma} target="_blank" rel="noreferrer" aria-label="Events Calendar">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20a2 2 0 002 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11zM9 11H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm-8 4H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2z" />
              </svg>
            </a>
            <a href={site.social.linktree} target="_blank" rel="noreferrer" aria-label="Linktree">
              <svg viewBox="0 0 24 24" fill="currentColor">
                <path d="M7.953 15.066l-.038-4.036 4.044-.006v-2.93l-4.044.006.038-3.995L5.03 6.998l2.89 3.035-2.89 2.993 2.923 2.04zm8.091 0l2.924-2.04-2.89-2.993 2.89-3.035-2.923 2.893.038 3.995-4.044-.006v2.93l4.044.006-.038 4.036 2.923-2.893zM12 19.921L9.077 16.95H7.953v2.97L12 24l4.047-4.08v-2.97h-1.124L12 19.921z" />
              </svg>
            </a>
            <FooterQr />
          </div>
          <a className={styles.email} href={`mailto:${site.contactEmail}`}>
            {site.contactEmail}
          </a>
        </div>
        <div className={styles.groups}>
          <div>
            <h2>Get involved</h2>
            <ul>
              <li>
                <Link href="/donate">Donate</Link>
              </li>
              <li>
                <Link href="/events">Events</Link>
              </li>
              <li>
                <Link href={site.openLetterPath}>Open letter</Link>
              </li>
              <li>
                <Link href={whatsappJoinPath("footer")}>WhatsApp community</Link>
              </li>
              <li>
                <a href={site.shopUrl} target="_blank" rel="noreferrer">
                  Shop
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h2>About us</h2>
            <ul>
              <li>
                <Link href="/jobs">Jobs</Link>
              </li>
              <li>
                <Link href="/press">Press</Link>
              </li>
            </ul>
          </div>
          <div>
            <h2>Your data</h2>
            <ul>
              <li>
                <Link href="/privacy">Privacy</Link>
              </li>
              <li>
                <CookieSettingsLink />
              </li>
              <li>
                <Link href="/contact-preferences">Contact preferences</Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className={`container ${styles.bottom}`}>
        <small>
          © <span id="year"></span> PauseAI UK
        </small>
        <small>
          For press enquiries, contact <a href={`mailto:${site.pressEmail}`}>{site.pressEmail}</a>.
        </small>
      </div>
    </footer>
  );
}
