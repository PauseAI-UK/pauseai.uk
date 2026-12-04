import type { ReactNode } from "react";
import type { PageKind } from "@/lib/staff-page-kinds";
import { staffPageHref, type StaffPageId } from "@/lib/staff-sections";
import Breadcrumb, { type Crumb } from "./Breadcrumb";
import styles from "./Page.module.css";
import { shellCopy } from "../shell/copy";

/** Where a page below the navigation's is: the navigation's page it's under, any pages between, and its own name. */
type Trail = { under: StaffPageId; via?: Crumb[]; here: string };

/** A page's head, and under it the strips of what waits there (PageStrips), which need the head to sit under. */
type Head = { head: ReactNode; strips: ReactNode };

type Props = { kind: PageKind; corner?: ReactNode; children: ReactNode } & (
  Trail | { [Key in keyof Trail]?: undefined }
) &
  (Head | { [Key in keyof Head]?: undefined });

/**
 * A staff page, whole: every page.tsx returns one, saying which kind of page
 * it is (lib/staff-page-kinds.ts). A page the navigation leads to starts
 * with its head. Any other says where it is, and starts with the trail to
 * there (Breadcrumb): the navigation's own name for the page it's `under`,
 * so the trail and the link marked in the sidebar agree, then the pages
 * `via` which it's reached, then `here`; with `corner` at the trail's
 * right, such as a draft's Watch button, as a draft has no band for it.
 * A page with notifications' strips gives its `head`, its PageHead or a
 * record's Band, and the `strips` (PageStrips) follow it, before the rest.
 */
export default function Page({ kind, under, via = [], here, corner, head, strips, children }: Props) {
  const trail = under && (
    <Breadcrumb steps={[{ href: staffPageHref(under), label: shellCopy.nav[under] }, ...via]} here={here} />
  );
  return (
    <div className={styles.page} data-page-kind={kind}>
      {corner ? (
        <div className={styles.top}>
          {trail}
          <div className={styles.corner}>{corner}</div>
        </div>
      ) : (
        trail
      )}
      {head}
      {strips}
      {children}
    </div>
  );
}
