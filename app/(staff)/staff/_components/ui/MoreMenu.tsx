import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/Button";
import Menu, { menuItemsClass } from "./Menu";

/** Three dots, drawn so they're evenly spaced in any browser, whatever its fonts have for "⋯". */
function MoreDots() {
  return (
    <svg width="14" height="4" viewBox="0 0 14 4" fill="currentColor" aria-hidden="true">
      <circle cx="2" cy="2" r="1.5" />
      <circle cx="7" cy="2" r="1.5" />
      <circle cx="12" cy="2" r="1.5" />
    </svg>
  );
}

/**
 * ⋯, a button whose menu holds what else can be done with a page or a row
 * besides its main buttons: `children`, each a menu's item (Menu.tsx).
 * `name` says what it's for to a screen reader, as its label is only the
 * dots; `trigger` is its look, a small ghost button unless given another.
 * `id` must be unique on the page.
 */
export default function MoreMenu({
  id,
  name,
  trigger = buttonClass({ variant: "ghost", size: "small", fit: true }),
  children,
}: {
  id: string;
  name: string;
  trigger?: string;
  children: ReactNode;
}) {
  return (
    <Menu id={id} trigger={trigger} name={name} label={<MoreDots />}>
      <div className={menuItemsClass}>{children}</div>
    </Menu>
  );
}
