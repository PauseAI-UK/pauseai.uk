"use client";

import { usePathname } from "next/navigation";
import Actions from "@/components/ui/Actions";
import { buttonClass } from "@/components/ui/Button";
import { sectionOf, staffPartAt, type StaffPartId } from "@/lib/staff-sections";
import Alert from "../ui/Alert";
import Page from "../ui/Page";
import PageHead from "../ui/PageHead";
import { shellCopy } from "./copy";

/** The permission a part needs, in words: its name, with its section's where they differ, as Campaigns is in Supporters. */
function partNamed(part: StaffPartId): string {
  const name = shellCopy.nav.parts[part];
  const section = shellCopy.nav.sections[sectionOf(part)];
  return name === section ? shellCopy.forbidden.alone(name) : shellCopy.forbidden.within(name, section);
}

/**
 * What a staff page says in place of itself to someone who can't open its
 * part (the signed-in pages' forbidden.tsx), laid out as the page of an
 * error is (StaffError): beside the navigation, which stays, an amber strip
 * naming the part, then a button for each admin, who can tick it for them,
 * to email them. The part is the address's, read in the browser, as Next
 * renders this with the layout, which a link to another page keeps. Without
 * a part, as for an address outside the tree, the strip names none.
 */
/**
 * Each admin's button's look. A plain link, not a StaffLink: it opens an
 * email, not a page, so there's no next page to show the wait for.
 */
const looksLikeAButton = buttonClass({ variant: "ghost" });

export default function StaffForbidden({ admins }: { admins: string[] }) {
  const part = staffPartAt(usePathname())?.id;
  const copy = shellCopy.forbidden;
  const where = part && partNamed(part);
  const subject = encodeURIComponent(part ? copy.subject(shellCopy.nav.parts[part]) : copy.anySubject);
  return (
    <Page kind="form">
      <PageHead>{copy.title}</PageHead>
      <Alert tone="amber">{where ? copy.words(where) : copy.anyWords}</Alert>
      <Actions>
        {admins.map((admin) => (
          <a key={admin} href={`mailto:${admin}?subject=${subject}`} className={looksLikeAButton}>
            {copy.email(admin)}
          </a>
        ))}
      </Actions>
    </Page>
  );
}
