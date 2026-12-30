import { Fragment, type ReactNode } from "react";
import { markedPieces } from "@/lib/marked";

/** How each named part is drawn, given its words, which are empty for one whose words aren't the copy's. */
export type MarkedParts = Record<string, (words: string) => ReactNode>;

/**
 * Words from a copy file with parts of them marked (lib/marked.ts): what's
 * between `**` in bold, what's between backticks as code, and each named
 * part as `parts` draws it. "Under **Webhooks** on [your calendar](calendar)"
 * shows Webhooks in bold, and "your calendar" as the caller's link.
 */
export default function Marked({ words, parts = {} }: { words: string; parts?: MarkedParts }) {
  return markedPieces(words).map((piece, n) => {
    if (piece.as === "part") {
      const draw = parts[piece.name];
      if (!draw) throw new Error(`Nothing draws the part named ${piece.name} in "${words}"`);
      return <Fragment key={n}>{draw(piece.words)}</Fragment>;
    }
    if (piece.as === "bold") return <strong key={n}>{piece.words}</strong>;
    if (piece.as === "code") return <code key={n}>{piece.words}</code>;
    return piece.words;
  });
}
