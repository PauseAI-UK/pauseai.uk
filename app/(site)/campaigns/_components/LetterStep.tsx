import type { ReactNode } from "react";
import { HeroBand } from "./CampaignHero";

/**
 * A page of its own after a campaign's form: writing the letter, the
 * preview, or "sent". One centred column, the letter's width: anything
 * `before` its heading, such as a link back, its heading, then what's on
 * it. Then, full width, anything `after` it.
 */
export default function LetterStep({
  title,
  before,
  children,
  after,
}: {
  title: string;
  before?: ReactNode;
  children: ReactNode;
  after?: ReactNode;
}) {
  return (
    <main>
      <HeroBand step>
        {before}
        <h1>{title}</h1>
        {children}
      </HeroBand>
      {after}
    </main>
  );
}
