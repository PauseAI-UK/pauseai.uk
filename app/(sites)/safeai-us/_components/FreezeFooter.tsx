import SocialIcon from "@/components/ui/SocialIcon";
import { freezeContacts } from "@/lib/content/safeai-us/march";
import styles from "../freeze.module.css";

/** The foot of every page of March to Freeze AI's: its X and Instagram accounts, and its email addresses. */
export default function FreezeFooter() {
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles["footer-row"]}`}>
        <div className={styles["footer-icons"]}>
          <a href={freezeContacts.x} target="_blank" rel="noreferrer" aria-label="X">
            <SocialIcon site="x" />
          </a>
          <a href={freezeContacts.instagram} target="_blank" rel="noreferrer" aria-label="Instagram">
            <SocialIcon site="instagram" />
          </a>
        </div>
        <div className={styles["footer-emails"]}>
          {freezeContacts.emails.map((email) => (
            <a key={email} href={`mailto:${email}`}>
              {email}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
