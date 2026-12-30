// Words from a copy file with parts of them marked, so that a sentence with
// a link or a bold word in it is kept whole. components/ui/Marked.tsx draws
// them. The marks:
//
// - what another site's screen says, or what's stressed, between `**`, in
//   bold;
// - what to type there, between backticks, as code;
// - a part its component draws, such as a link, named in round brackets
//   after its words: "On Luma, open [your calendars](calendars)";
// - a part whose words aren't the copy's, such as an address, by its name in
//   curly brackets: "Email to {address} bounced".
//
// Only the copy's own words are read for marks, so what a person or another
// service wrote goes in as a part, never into the words.
const MARKS = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([\w-]+\)|\{[\w-]+\})/;

/** A piece of marked words: plain, bold or code; or a named part, its words empty where they aren't the copy's. */
export type MarkedPiece =
  { as: "plain" | "bold" | "code"; words: string } | { as: "part"; words: string; name: string };

/** Marked words in pieces, in order. */
export function markedPieces(marked: string): MarkedPiece[] {
  return marked.split(MARKS).map((piece): MarkedPiece => {
    // Split keeps each mark as a piece of its own, so how one starts and ends says which it is.
    const [, words, name] = /^\[([^\]]+)\]\(([\w-]+)\)$/.exec(piece) ?? [];
    if (name) return { as: "part", words, name };
    if (/^\{[\w-]+\}$/.test(piece)) return { as: "part", words: "", name: piece.slice(1, -1) };
    if (/^\*\*[^*]+\*\*$/.test(piece)) return { as: "bold", words: piece.slice(2, -2) };
    if (/^`[^`]+`$/.test(piece)) return { as: "code", words: piece.slice(1, -1) };
    return { as: "plain", words: piece };
  });
}

/** Marked words as they read, without their marks. `said` has the words of each part in curly brackets. */
export function unmarked(marked: string, said: Record<string, string> = {}): string {
  return markedPieces(marked)
    .map((piece) => (piece.as === "part" && !piece.words ? said[piece.name] : piece.words))
    .join("");
}

/** The words of the part of `marked` named `name`, such as a link's. */
export function partWords(marked: string, name: string): string {
  return markedPieces(marked).find((piece) => piece.as === "part" && piece.name === name)!.words;
}
