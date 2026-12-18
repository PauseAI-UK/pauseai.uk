"use client";

import { useState } from "react";
import FreezeCombo from "./FreezeCombo";

/** `text` as what's typed is compared: lower case, without its accents. */
const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Whether `name`, from the start of one of its words, starts with `typed`: "king" finds "United Kingdom". */
const starts = (name: string, typed: string) =>
  plain(name)
    .split(/\s+/)
    .some((_, at, words) => words.slice(at).join(" ").startsWith(typed));

/**
 * The form's country field: one of `options`, typed to search or picked
 * from the list (FreezeCombo). Its box shows the one `chosen`, by its place
 * in `options`. Focusing or clicking it empties it to search, the one
 * chosen greyed in it, and lists them all, the arrow keys on the one
 * chosen; typing lists those a word of whose name starts with what's
 * typed. Choosing one tells `onChoose`, and Escape, or leaving the box,
 * puts it back as it was. `hint` goes under it, and `none` is what the
 * list says when nothing matches.
 */
export default function FreezeCountryField({
  label,
  hint,
  none,
  options,
  chosen,
  onChoose,
}: {
  label: string;
  hint: string;
  none: string;
  options: readonly string[];
  chosen: number;
  onChoose: (index: number) => void;
}) {
  // What's typed to search, or null while the box shows the one chosen.
  const [typed, setTyped] = useState<string | null>(null);

  const sought = plain((typed ?? "").trim());
  const matches = options.map((_, index) => index).filter((index) => starts(options[index], sought));

  return (
    <FreezeCombo
      label={label}
      hint={hint}
      none={none}
      value={typed ?? options[chosen]}
      placeholder={options[chosen]}
      options={matches.map((index) => ({ key: index, label: options[index], chosen: index === chosen }))}
      startOn={chosen}
      mark
      onOpen={() => setTyped("")}
      onType={setTyped}
      onClose={() => setTyped(null)}
      onChoose={(at) => onChoose(matches[at])}
    />
  );
}
