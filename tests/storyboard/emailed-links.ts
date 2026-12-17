// Whose address an email's links to the build go to. On the live site each
// organisation has its own address, and so has the build under test
// (addressOf(), ./fixtures.ts), so an email from one organisation that
// links to another's address is a link to the wrong site. Every flow checks
// the emails it had the build send, once it has passed (./fixtures.ts).
import { ORGANISATIONS, type Organisation } from "@/lib/organisations";
import type { OutboxEmail } from "@/lib/server/fixtures/outbox";

/**
 * The organisation an email is from, by its From address's domain: the
 * domain its mailboxes are at, or one under it, as a letter's address is.
 * None for an address at no organisation's.
 */
export function senderOf(email: Pick<OutboxEmail, "From">): Organisation | undefined {
  const domain = /@([^\s<>"]+)>?\s*$/.exec(email.From)?.[1].toLowerCase();
  return ORGANISATIONS.find(({ email: its }) => domain === its.domain || domain?.endsWith(`.${its.domain}`));
}

/** The origin a link is at, or none for words that only look like one. */
function originOf(link: string): string | undefined {
  try {
    return new URL(link).origin;
  } catch {
    return undefined;
  }
}

/**
 * The links in `email`, in its words or its HTML, that go to another
 * organisation's address on the build than the one it's from, each once.
 * `addressOf` gives each organisation's address there. A link anywhere
 * else, such as an event's page on Luma, isn't the build's, and an email
 * from no organisation has none to compare.
 */
export function strayLinks(
  email: Pick<OutboxEmail, "From" | "TextBody" | "HtmlBody">,
  addressOf: (organisation: Organisation) => string,
): string[] {
  const from = senderOf(email);
  if (!from) return [];
  const own = new URL(addressOf(from)).origin;
  const others = ORGANISATIONS.map((each) => new URL(addressOf(each)).origin).filter((origin) => origin !== own);
  const links = `${email.TextBody}\n${email.HtmlBody ?? ""}`.match(/https?:\/\/[^\s"'<>]+/g) ?? [];
  return [...new Set(links)].filter((link) => others.includes(originOf(link) ?? ""));
}
