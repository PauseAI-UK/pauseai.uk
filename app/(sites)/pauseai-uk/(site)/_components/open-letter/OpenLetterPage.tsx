import Image from "next/image";
import Link from "next/link";
import { ButtonAnchor } from "@/components/ui/Button";
import { SegmentedLinks } from "@/components/ui/Controls";
import Section, { SectionHeader } from "@/components/ui/Section";
import { OPEN_LETTERS, type OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import type {
  OpenLetter,
  ProminentSignatory,
  Signatures,
  SigningAsked,
  SigningInput,
} from "@/lib/open-letters/open-letters";
import Crowd from "./Crowd";
import SignedBanner from "./SignedBanner";
import SignForm from "./SignForm";
import styles from "./OpenLetter.module.css";

/** Every letter's page, for the switch between them. */
const LETTERS = Object.values<OpenLetter>(OPEN_LETTERS).map(({ university, path }) => ({
  label: university,
  href: path,
}));

/**
 * An open letter's page: a switch to the other universities'; how many have signed, over the crowd of them;
 * the letter, its form beside it, which `ask` answers; who has signed; and
 * who sent it.
 */
export default function OpenLetterPage({
  name,
  signatures,
  justSigned = false,
  turnstileSiteKey,
  ask,
}: {
  name: OpenLetterName;
  signatures: Signatures;
  /** Whether whoever is looking has just signed it. */
  justSigned?: boolean;
  turnstileSiteKey?: string;
  ask: (name: OpenLetterName, input: SigningInput) => Promise<SigningAsked>;
}) {
  const letter: OpenLetter = OPEN_LETTERS[name];
  const { university, spells, domains, emailExample, colleges, contact } = letter;
  return (
    <>
      {justSigned && <SignedBanner />}
      <section className={styles.hero}>
        <div className="container">
          <div className={styles.switch}>
            <SegmentedLinks label={copy.switch} links={LETTERS} current={letter.path} />
          </div>
          <div className={styles.top}>
            <h1>{copy.title(university)}</h1>
            <div className={styles.ask}>
              <p className={styles.count}>
                <strong>{signatures.count.toLocaleString("en-GB")}</strong> {copy.signed(signatures.count)}
              </p>
              <ButtonAnchor variant="primary" size="large" fit href="#sign">
                {copy.signLink}
              </ButtonAnchor>
            </div>
          </div>
          <Crowd name={name} spells={spells} signatures={signatures} />
        </div>
      </section>
      <Section>
        <div className={`container ${styles.columns}`}>
          <article id="letter" className={styles.paper} aria-label={copy.letter}>
            <div className={styles.letterhead}>
              <Image
                src="/pauseai-uk/images/logos/PauseAI-Logo-Orange-Black-Logo-Transparent.svg"
                alt=""
                width={1124}
                height={446}
              />
            </div>
            {letter.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </article>
          <div id="sign" className={styles.sign}>
            <SignForm
              name={name}
              letter={{ university, domains, emailExample, colleges }}
              turnstileSiteKey={turnstileSiteKey}
              ask={ask}
            />
          </div>
        </div>
      </Section>
      <Section id="signatories" tone="muted">
        <div className="container">
          <Signatories signatures={signatures} prominent={letter.prominent} contact={contact} />
        </div>
      </Section>
      <Section>
        <div className="container">
          <SectionHeader title={copy.about.title} />
          <div className={styles.prose}>
            {letter.about.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <p>
              <Link href={letter.groupPath}>{copy.about.group}</Link>
            </p>
            <p className={styles.small}>{copy.about.notOfficial(university)}</p>
          </div>
        </div>
      </Section>
    </>
  );
}

/**
 * Who has signed: the prominent, with their words; an invitation to join
 * them; then everyone who chose to be named, and how many didn't.
 */
export function Signatories({
  signatures: { count, named },
  prominent,
  contact,
}: {
  signatures: Signatures;
  prominent: readonly ProminentSignatory[];
  contact: string;
}) {
  const others = count - named.length;
  return (
    <>
      <SectionHeader title={copy.signatories.title} />
      <div className={styles.prose}>
        {prominent.length > 0 && (
          <>
            <h3>{copy.signatories.prominent}</h3>
            <div className={styles.prominent}>
              {prominent.map((person) => (
                <figure key={person.name}>
                  {person.quote && <blockquote>“{person.quote}”</blockquote>}
                  <figcaption>
                    <strong>{person.name}</strong> {person.role}
                  </figcaption>
                </figure>
              ))}
            </div>
          </>
        )}
        <p>
          {copy.signatories.invite} <a href={`mailto:${contact}`}>{contact}</a>.
        </p>
      </div>
      {named.length > 0 && (
        <>
          <h3>{copy.signatories.named}</h3>
          <ul className={styles.names}>
            {named.map((person) => (
              <li key={person.number}>
                {person.name}
                {person.college && <span>, {person.college}</span>}
              </li>
            ))}
          </ul>
          {others > 0 && <p>{copy.signatories.others(others)}</p>}
        </>
      )}
    </>
  );
}
