import type { ReactNode } from "react";
import { m } from "../../_components/classes";

/** A plain page of AI Treaty Now's, a band of its own under its header, as its 404 is: the contact preferences page. */
export default function TreatyProse({ children }: { children: ReactNode }) {
  return (
    <main id="main" className={m("band")}>
      <div className={`container ${m("stack")}`}>{children}</div>
    </main>
  );
}
