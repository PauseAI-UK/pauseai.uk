import Marked from "@/components/ui/Marked";
import { Muted } from "@/components/ui/Text";
import type { GmailFind } from "@/lib/letters/links";
import CopyButton from "../ui/CopyButton";
import styles from "./FindInGmail.module.css";
import { lettersCopy } from "./copy";

const copy = lettersCopy.findInGmail;

/** Where the search finds it: policy@'s members' mail, the mailbox it's in, or, when that isn't known, the one it went from. */
function whereFor(find: GmailFind): string {
  if (find.inPolicyGroup) return copy.policyGroup;
  return find.mailbox ? copy.where(find.mailbox) : copy.whereUnknown;
}

/**
 * Copy Gmail search, a button that copies the search for a letter in
 * Gmail, then says Copied!, and in a Notice under it to paste it into Gmail
 * search, and under that, lighter, where (whereFor). The
 * search works in any mailbox, a delegate's too (lib/letters/links.ts). It
 * isn't shown, as an ID means nothing to read. Nothing when there's nothing
 * to find.
 */
export default function FindInGmail({ find }: { find: GmailFind | null }) {
  if (!find) return null;
  return (
    <CopyButton
      text={find.search}
      label={copy.copy}
      copied={copy.copied}
      failed={copy.failed}
      close={copy.close}
      note={
        <>
          <strong className={styles.line}>
            <Marked words={copy.next} parts={{ stressed: (words) => <em>{words}</em> }} />
          </strong>
          <Muted>
            <span className={styles.line}>{whereFor(find)}</span>
          </Muted>
        </>
      }
    />
  );
}
