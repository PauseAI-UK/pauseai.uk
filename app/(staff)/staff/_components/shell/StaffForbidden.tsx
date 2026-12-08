import { sectionOf, type StaffPartId } from "@/lib/staff-sections";
import Page from "../ui/Page";
import PageHead from "../ui/PageHead";
import StaffMember from "../ui/StaffMember";
import { shellCopy } from "./copy";
import styles from "./StaffForbidden.module.css";

/**
 * What a staff page says in place of itself to someone who can't open its
 * part (the signed-in pages' forbidden.tsx): beside the navigation, which
 * stays, the part they need and its section, then the admins, who can tick
 * it for them, each a link to email them.
 */
export default function StaffForbidden({ part, admins }: { part: StaffPartId; admins: string[] }) {
  const copy = shellCopy.forbidden;
  const name = shellCopy.nav.parts[part];
  return (
    <Page kind="form">
      <PageHead intro={copy.words(name, shellCopy.nav.sections[sectionOf(part)])}>{copy.title(name)}</PageHead>
      <ul className={styles.admins}>
        {admins.map((admin) => (
          <li key={admin}>
            <a href={`mailto:${admin}?subject=${encodeURIComponent(copy.subject(name))}`}>
              <StaffMember email={admin} />
            </a>
          </li>
        ))}
      </ul>
    </Page>
  );
}
