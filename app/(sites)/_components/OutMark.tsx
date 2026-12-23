import { marchPlacesCopy } from "@/lib/content/march-places";
import { m } from "./classes";

/** After a link's words, the mark that it opens another site, in a new tab, in the words' colour. */
export default function OutMark() {
  return (
    <svg
      className={m("out-mark")}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={marchPlacesCopy.newTab}
    >
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  );
}
