"use client";

import { useSearchParams } from "next/navigation";
import { Fragment, Suspense, type ReactNode } from "react";

/** A component's section of a group's page, by its anchor. */
export type Section = { id: string; section: ReactNode };

/**
 * A group's sections: all of them, or with `?only=<anchor>`, that one alone,
 * the rest not rendered. The storyboard pictures each component that way
 * (tests/storyboard/gallery.spec.ts), so a frame's page is as short as its
 * component, whatever the group: it changes the query in the browser, which
 * shows the next without asking the server for anything. An anchor no
 * section has shows them all, as a page built ahead of time does till it's
 * in the browser.
 */
export default function GallerySections({ sections }: { sections: Section[] }) {
  const all = <Shown sections={sections} />;
  return (
    <div data-gallery-sections>
      <Suspense fallback={all}>
        <Only sections={sections} />
      </Suspense>
    </div>
  );
}

/**
 * The sections `?only=` asks for. The one picked is put on the page afresh,
 * as if it were alone: an example that opens a bubble as it loads opens it
 * again, though another example's bubble had closed it, as opening one
 * closes any other.
 */
function Only({ sections }: { sections: Section[] }) {
  const only = useSearchParams().get("only");
  const picked = sections.filter((section) => section.id === only);
  return picked.length ? <Shown sections={picked} alone /> : <Shown sections={sections} />;
}

function Shown({ sections, alone = false }: { sections: Section[]; alone?: boolean }) {
  return sections.map(({ id, section }) => <Fragment key={alone ? `alone:${id}` : id}>{section}</Fragment>);
}
