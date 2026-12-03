"use client";

import { useState } from "react";
import { suggestedSlug } from "@/lib/slugs";

/**
 * A new thing's slug box, which `name` fills (suggestedSlug) until staff
 * type their own. Once they've emptied it, the next change to the name
 * fills it again, rather than at once, so they can type into it empty.
 */
export function useSuggestedSlug(name: string) {
  // What staff typed, or null while the name fills the box.
  const [typed, setTyped] = useState<string | null>(null);
  return {
    slug: typed ?? suggestedSlug(name),
    type: (slug: string) => setTyped(slug),
    /** Call as the name changes. */
    renamed: () => {
      if (typed === "") setTyped(null);
    },
  };
}
