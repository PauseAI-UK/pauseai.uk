"use client";

import { usePathname } from "next/navigation";
import { sectionOf, staffPartAt } from "@/lib/staff-sections";
import Page from "../ui/Page";
import PageHead from "../ui/PageHead";
import StaffMember from "../ui/StaffMember";
import { shellCopy } from "./copy";
import styles from "./StaffForbidden.module.css";

/**
 * What a staff page says in place of itself to someone who can't open its
 * part (the signed-in pages' forbidden.tsx): beside the navigation, which
 * stays, the part they need and its section, then the admins, who can tick
 * it for them, each a link to email them. The part is the address's, read
 * in the browser, as Next renders this with the layout, which a link to
 * another page keeps. Without a part, as for an address outside the tree,
 * it says only that they can't open the page.
 */
export default function StaffForbidden({ admins }: { admins: string[] }) {
  const part = staffPartAt(usePathname())?.id;
  const copy = shellCopy.forbidden;
  const name = part && shellCopy.nav.parts[part];
  return (
    <Page kind="form">
      <PageHead intro={part ? copy.words(name!, shellCopy.nav.sections[sectionOf(part)]) : copy.anyWords}>
        {part ? copy.title(name!) : copy.anyTitle}
      </PageHead>
      <ul className={styles.admins}>
        {admins.map((admin) => (
          <li key={admin}>
            <a href={`mailto:${admin}?subject=${encodeURIComponent(part ? copy.subject(name!) : copy.anySubject)}`}>
              <StaffMember email={admin} />
            </a>
          </li>
        ))}
      </ul>
    </Page>
  );
}
