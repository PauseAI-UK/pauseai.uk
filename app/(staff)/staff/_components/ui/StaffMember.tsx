import { Fragment } from "react";
import { staffMemberText } from "@/lib/staff-member";

/**
 * A staff member, named as staffMemberText names them, free to break
 * before the @ so a narrow column wraps it there. Every staff page names a
 * staff member with it, or with StaffSentence in a sentence. `whole` keeps
 * the address unbroken, for a place that cuts a long one short on its one
 * line instead: Chrome breaks at a <wbr> even where the line can't wrap.
 */
export default function StaffMember({ email, whole = false }: { email: string; whole?: boolean }) {
  const [name, domain] = staffMemberText(email).split(/(?=@)/);
  return (
    <span>
      {name}
      {domain && (
        <>
          {!whole && <wbr />}
          {domain}
        </>
      )}
    </span>
  );
}

/** Stands for the staff member in a sentence, till StaffSentence puts them there. */
const WHO = "\u0000";

/**
 * A sentence of copy that names a staff member, `words` given who as a
 * string, with StaffMember where it names them.
 */
export function StaffSentence({ words, email }: { words: (who: string) => string; email: string }) {
  return words(WHO)
    .split(WHO)
    .map((part, i) => (
      <Fragment key={i}>
        {i > 0 && <StaffMember email={email} />}
        {part}
      </Fragment>
    ));
}
