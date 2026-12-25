import Image from "next/image";
import SocialIcon from "@/components/ui/SocialIcon";
import { board } from "@/lib/content/pauseai-uk/board";
import styles from "./BoardSection.module.css";

// The board members, with links to their websites and X accounts.
export default function BoardSection() {
  return (
    <section className={styles.board}>
      <div className={`container ${styles.inner}`}>
        <h2>Our board</h2>
        <div className={styles.boardGrid}>
          {board.map((member) => (
            <article key={member.name} className={styles.boardCard}>
              <Image className={styles.boardPhoto} src={member.imageSrc} alt={member.name} width={320} height={320} />
              <h3 className={styles.boardName}>{member.name}</h3>
              <p className={styles.boardRole}>{member.role}</p>
              <div className={styles.boardLinks}>
                <a
                  href={member.website}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${member.name} website`}
                  title="Website"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                    <circle cx="12" cy="12" r="9.5" />
                    <ellipse cx="12" cy="12" rx="4.2" ry="9.5" />
                    <path d="M2.9 8.8h18.2M2.9 15.2h18.2" strokeLinecap="round" />
                  </svg>
                </a>
                <a href={member.x} target="_blank" rel="noreferrer" aria-label={`${member.name} on X`} title="X">
                  <SocialIcon site="x" />
                </a>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
