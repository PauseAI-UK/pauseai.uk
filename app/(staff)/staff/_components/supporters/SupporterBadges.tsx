import Tag from "@/components/ui/Tag";
import { cameByWhatsApp, signedUpForMarch, wantsMarchNearby, type SupporterSummary } from "@/lib/supporters/supporters";
import styles from "./SupporterBadges.module.css";
import { supportersCopy } from "./copy";

/** What a supporter is to us, in words, as a download has them. */
export function supporterBadgeWords(supporter: SupporterSummary): string {
  const badges = supportersCopy.supporters.badges;
  return [
    supporter.member && badges.member,
    supporter.lumaContact && badges.lumaContact,
    supporter.events > 0 && badges.registered,
    supporter.letters > 0 && badges.letter,
    signedUpForMarch(supporter.sources) && badges.march,
    wantsMarchNearby(supporter.sources) && badges.marchNearby,
    supporter.sources.includes("paper-signup") && badges.paper,
    cameByWhatsApp(supporter.sources) && badges.whatsapp,
  ]
    .filter(Boolean)
    .join("; ");
}

/**
 * What a supporter is to us, as lozenges: a member, a contact of the Luma
 * calendar, registered for events, wrote to their MP, signed up for a
 * march, asked to be told of one nearby, signed up on a paper form, in our
 * WhatsApp community. Coloured by how
 * involved it shows them to be: green for a member, blue for having taken
 * part (an event, a letter), and grey for having signed up. Small in the
 * list, to keep its rows low; `large` on their own page, which has the room.
 */
export default function SupporterBadges({ supporter, large }: { supporter: SupporterSummary; large?: boolean }) {
  const badges = supportersCopy.supporters.badges;
  return (
    <span className={large ? `${styles.badges} ${styles.large}` : styles.badges}>
      {supporter.member && <Tag tone="green">{badges.member}</Tag>}
      {supporter.lumaContact && <Tag>{badges.lumaContact}</Tag>}
      {supporter.events > 0 && <Tag tone="blue">{badges.registered}</Tag>}
      {supporter.letters > 0 && <Tag tone="blue">{badges.letter}</Tag>}
      {signedUpForMarch(supporter.sources) && <Tag>{badges.march}</Tag>}
      {wantsMarchNearby(supporter.sources) && <Tag>{badges.marchNearby}</Tag>}
      {supporter.sources.includes("paper-signup") && <Tag>{badges.paper}</Tag>}
      {cameByWhatsApp(supporter.sources) && <Tag>{badges.whatsapp}</Tag>}
    </span>
  );
}
