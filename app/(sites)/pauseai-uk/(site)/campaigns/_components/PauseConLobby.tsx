import { ButtonLink } from "@/components/ui/Button";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import { PAUSECON_SIGN_UP_PATH, pauseConLobbyAhead } from "@/lib/conferences/pausecon-uk-2027";
import styles from "./PauseConLobby.module.css";

const words = copy.sent.lobby;

/** Under the thanks for a letter, until PauseCon's lobby day is over: come to it and lobby their MP in person. */
export default function PauseConLobby({ at }: { at: Date }) {
  if (!pauseConLobbyAhead(at)) return null;
  return (
    <section className={styles.lobby} aria-labelledby="pausecon-lobby">
      <h2 id="pausecon-lobby" className={styles.heading}>
        {words.heading}
      </h2>
      <p className={styles.line}>{words.line}</p>
      <ButtonLink variant="primary" href={PAUSECON_SIGN_UP_PATH}>
        {words.signUp}
      </ButtonLink>
    </section>
  );
}
