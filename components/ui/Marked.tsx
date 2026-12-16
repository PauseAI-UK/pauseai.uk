/**
 * Words from a copy file with parts of them marked: what another site's
 * screen says, between `**`, in bold, and what to type there, between
 * backticks, as code. "Under **Webhooks**, give `postmark` as the username"
 * shows Webhooks in bold and postmark as code. Anything else is as written.
 */
export default function Marked({ words }: { words: string }) {
  return words
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/)
    .map((part, n) =>
      part.startsWith("**") ? (
        <strong key={n}>{part.slice(2, -2)}</strong>
      ) : part.startsWith("`") ? (
        <code key={n}>{part.slice(1, -1)}</code>
      ) : (
        part
      ),
    );
}

/** Words as Marked shows them, without their marks: for a test that finds them on the page. */
export function unmarked(words: string): string {
  return words.replace(/\*\*|`/g, "");
}
