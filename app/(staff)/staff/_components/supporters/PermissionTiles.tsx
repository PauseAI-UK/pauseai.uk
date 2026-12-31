import { staffHref } from "@/lib/staff-links";
import type { Organisation } from "@/lib/organisations";
import { TEXT_PROVIDERS } from "@/lib/providers";
import { useId, type ReactNode } from "react";
import ExternalLink from "../ui/ExternalLink";
import StaffLink from "../ui/StaffLink";
import HelpButton from "@/components/ui/HelpButton";
import {
  isAddingList,
  listAnswers,
  WAYS,
  type Channel,
  type ContactPermission,
  type List,
  type Way,
} from "@/lib/supporters/contact-permissions";
import { phoneWords } from "@/lib/phone";
import { staffDate } from "@/lib/staff-time";
import ChannelIcon from "@/components/ui/ChannelIcon";
import Tag from "@/components/ui/Tag";
import { BubbleBox } from "@/components/ui/Bubble";
import styles from "./PermissionTiles.module.css";
import { supportersCopy } from "./copy";

const copy = supportersCopy.supporters.detail.permissions;

/**
 * The short reason for an answer, with when and where it came from. A
 * blocked address's is what blocked it, or nothing for a cause the copy has
 * no words for.
 */
export function permissionReason(permission: ContactPermission, organisation: Organisation): string {
  const when = permission.at ? staffDate(permission.at, organisation) : "";
  if (permission.reason === "blocked") return copy.blockedBecause[permission.source ?? ""]?.(when) ?? "";
  const source = copy.sources[permission.source ?? ""] ?? copy.otherSource;
  return copy.reasons[permission.reason](when, source, permission.topic, permission.source);
}

/**
 * A list's name where a person's lists are shown: one that adds to another
 * is there only where it reaches them and that one doesn't (listAnswers),
 * so it has a name of its own for that (copy.adding).
 */
export function personListName(list: List): string {
  return isAddingList(list) ? copy.adding[list].name : supportersCopy.supporters.filters.lists[list];
}

/**
 * What a list is, behind its "?": who it's for, and what put them on it, in
 * groups: one, under "Who's on it", or one a way, each under its way's
 * heading; a group with nothing in it isn't shown.
 */
type Details = { about: string; on: { heading: string; on: string[] }[] };

/** What's behind a list's "?": its `name`, who it's for, then what put them on it. */
function ListDetails({ name, details }: { name: string; details: Details }) {
  return (
    <>
      <strong className={styles.topicTitle}>{copy.topicTitle(name)}</strong>
      <p>{details.about}</p>
      {details.on
        .filter((group) => group.on.length > 0)
        .map((group) => (
          <div key={group.heading}>
            <p className={styles.whoIsOn}>{group.heading}</p>
            <ul className={styles.on}>
              {group.on.map((one) => (
                <li key={one}>{one}</li>
              ))}
            </ul>
          </div>
        ))}
    </>
  );
}

/**
 * A list's name and details by `ways`: what put them on it by the one way,
 * as where the list is chosen by a way; by several, as a person's row shows
 * it, once if each way's is the same, else under each way's heading. On a
 * person's page (`person`), for one that adds to another, what it adds.
 */
function listDetails(list: List, ways: readonly Way[], person = false): { name: string; details: Details } {
  const words = person && isAddingList(list) ? copy.adding[list] : copy.details[list];
  const byWay = ways.map((way) => words.on[way]);
  const same = new Set(byWay.map((on) => on.join("\n"))).size === 1;
  return {
    name: person ? personListName(list) : supportersCopy.supporters.filters.lists[list],
    details: {
      about: words.about,
      // Each way's the same, so all of them together are any one of them.
      on: same
        ? [{ heading: copy.whoIsOn, on: [...new Set(byWay.flat())] }]
        : ways.map((way) => ({ heading: copy.whoIsOnBy[way], on: words.on[way] })),
    },
  };
}

/** A "?" that opens what a list means, in a bubble of its own. */
function DetailsHelp({ name, details }: { name: string; details: Details }) {
  const id = `list-help-${useId()}`;
  return (
    <>
      <HelpButton bubble={id} name={copy.listHelp(name)}>
        ?
      </HelpButton>
      <BubbleBox id={id} className={styles.popover}>
        <ListDetails name={name} details={details} />
      </BubbleBox>
    </>
  );
}

/**
 * A "?" that opens what one list means by one way, beside where it's
 * chosen by that way: a broadcast's list, and each in the Consent filter's
 * menus. Each has its own bubble, as one list can be in several menus at once.
 */
export function ListHelp({ list, way }: { list: List; way: Way }) {
  return <DetailsHelp {...listDetails(list, [way])} />;
}

/** The same "?" for those going to events, a broadcast's list that's under no consent. */
export function GoingHelp() {
  const { about, on } = copy.going;
  return <DetailsHelp name={copy.going.name} details={{ about, on: [{ heading: copy.whoIsOn, on }] }} />;
}

/**
 * An address or number as a link that contacts them by `way`: to email; to
 * a chat by the organisation's text provider, which is how it texts; or,
 * for a call, a number's texts and calls alike, or a text where the
 * organisation sends none, to ring.
 */
export function ContactLink({
  address,
  way,
  organisation,
}: {
  address: string;
  way: Channel | Way;
  organisation: Pick<Organisation, "country" | "texts">;
}) {
  if (way === "email") return <a href={`mailto:${address}`}>{address}</a>;
  const words = phoneWords(address, organisation.country);
  if (way === "text" && organisation.texts) {
    return <ExternalLink href={TEXT_PROVIDERS[organisation.texts.provider].chatLink(address)}>{words}</ExternalLink>;
  }
  return <a href={`tel:${address}`}>{words}</a>;
}

/**
 * The address or number a line is for, smaller, after a tiny icon of how
 * the line's answer would reach them (`icon`): an envelope, a speech bubble
 * for texts, or a handset for calls, or a number's texts and calls alike;
 * with `link`, as where we may contact them, a link that does it.
 */
function Address({
  channel,
  icon,
  address,
  link,
  organisation,
}: {
  channel: Channel;
  icon: Channel | Way;
  address: string;
  link: boolean;
  /** The organisation, whose country writes a number its way, and whose text provider a texted number is linked by. */
  organisation: Pick<Organisation, "country" | "texts">;
}) {
  return (
    <span className={styles.address}>
      <ChannelIcon channel={icon} label={copy[channel]} />
      {link ? (
        <ContactLink address={address} way={icon} organisation={organisation} />
      ) : channel === "email" ? (
        address
      ) : (
        phoneWords(address, organisation.country)
      )}
    </span>
  );
}

/** Why an answer is what it is; after a blocked address's, the link to Blocked addresses. */
function Reason({ permission, organisation }: { permission: ContactPermission; organisation: Organisation }) {
  const words = permissionReason(permission, organisation);
  const blocked = permission.reason === "blocked";
  return (
    <span className={styles.reason}>
      {blocked && words ? `${words} · ` : words}
      {blocked && <StaffLink href={staffHref.blockedAddresses}>{copy.seeBlocked}</StaffLink>}
    </span>
  );
}

/** An answer as a line shows it: one way's, or a number's text and call answers when they're the same in every way. */
type Line = { permission: ContactPermission; both: boolean };

/** Whether two answers by a number say the same, for the same reason, from the same source, since the same time. */
function same(a: ContactPermission, b: ContactPermission): boolean {
  return (
    a.address === b.address &&
    a.send === b.send &&
    a.reason === b.reason &&
    a.source === b.source &&
    a.at?.getTime() === b.at?.getTime()
  );
}

/** Each answer a line, but a call that says the same as its number's text, which goes on the text's line. */
function lines(permissions: ContactPermission[]): Line[] {
  const texts = permissions.filter((p) => p.way === "text");
  const merged = (p: ContactPermission) => p.way === "call" && texts.some((text) => same(text, p));
  return permissions
    .filter((p) => !merged(p))
    .map((permission) => ({
      permission,
      both: permission.way === "text" && permissions.some((p) => merged(p) && same(p, permission)),
    }));
}

/**
 * One list, a row: its name and the "?" with what it is; then each way and
 * address or number it has an answer for, email first, then texts, then
 * calls, with that answer in its words, green for a yes, and under it why,
 * where from and when. A number that can be texted and called alike, or
 * neither, for the same reason, has one line for both, a lozenge each.
 */
function ListRow({
  list,
  permissions,
  organisation,
}: {
  list: List;
  permissions: ContactPermission[];
  organisation: Organisation;
}) {
  const id = `why-${list}`;
  return (
    <li className={styles.item}>
      <span className={styles.head}>
        <span className={styles.topic}>{personListName(list)}</span>
        <HelpButton bubble={id} name={copy.why}>
          ?
        </HelpButton>
      </span>
      {lines(permissions).map(({ permission, both }) => (
        <span key={`${permission.way}-${permission.address}`} className={styles.answer} data-send={permission.send}>
          <span className={styles.line}>
            <Address
              channel={permission.channel}
              icon={both ? "phone" : permission.way}
              address={permission.address}
              organisation={organisation}
              link={permission.send === "yes"}
            />
            <span className={styles.tags}>
              {(both ? (["text", "call"] as const) : [permission.way]).map((way) => (
                <Tag key={way} tone={permission.send === "yes" ? "green" : undefined}>
                  {copy.answers[way][permission.send]}
                </Tag>
              ))}
            </span>
          </span>
          <Reason organisation={organisation} permission={permission} />
        </span>
      ))}
      <BubbleBox id={id} className={styles.popover}>
        <ListDetails
          {...listDetails(
            list,
            WAYS.filter((way) => permissions.some((p) => p.way === way)),
            true,
          )}
        />
      </BubbleBox>
    </li>
  );
}

/**
 * Luma's own messages, a row as a list's: its name and the "?" with what
 * they are; then each address that has joined our Luma calendar (`answers`,
 * lumaCalendarAnswers), whether it's on it now, green if so, and under it
 * since when, or what took it off and when. The address isn't a link, as
 * it's Luma that writes to it.
 */
function LumaRow({ answers, organisation }: { answers: ContactPermission[]; organisation: Organisation }) {
  const id = "why-luma";
  return (
    <li className={styles.item}>
      <span className={styles.head}>
        <span className={styles.topic}>{copy.luma.name}</span>
        <HelpButton bubble={id} name={copy.why}>
          ?
        </HelpButton>
      </span>
      {answers.map((answer) => (
        <span key={answer.address} className={styles.answer} data-send={answer.send}>
          <span className={styles.line}>
            <Address channel="email" icon="email" address={answer.address} link={false} organisation={organisation} />
            <span className={styles.tags}>
              <Tag tone={answer.send === "yes" ? "green" : undefined}>
                {answer.send === "yes" ? copy.luma.on : copy.luma.off}
              </Tag>
            </span>
          </span>
          <Reason organisation={organisation} permission={answer} />
        </span>
      ))}
      <BubbleBox id={id} className={styles.popover}>
        <strong className={styles.topicTitle}>{copy.topicTitle(copy.luma.name)}</strong>
        {copy.luma.about.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </BubbleBox>
    </li>
  );
}

/**
 * Whether we'd contact a supporter on each of the organisation's lists, a
 * row each, its answers as listAnswers has them, every address
 * and number it has an answer for in it, by email, then text, then call;
 * then Luma's own messages, for someone with an address that has joined
 * our Luma calendar (`luma`), on it now or not. With no row at all, `none`
 * in their place, so the card still says whether we can.
 */
export default function PermissionTiles({
  permissions,
  luma = [],
  none,
  organisation,
}: {
  permissions: ContactPermission[];
  luma?: ContactPermission[];
  none?: ReactNode;
  organisation: Organisation;
}) {
  const byWay = (a: ContactPermission, b: ContactPermission) => WAYS.indexOf(a.way) - WAYS.indexOf(b.way);
  const rows = organisation.consent.lists.flatMap((list) => {
    const own = listAnswers(list, permissions, organisation.consent).sort(byWay);
    return own.length > 0 ? [<ListRow organisation={organisation} key={list} list={list} permissions={own} />] : [];
  });
  if (rows.length === 0 && luma.length === 0) return none;
  return (
    <ul className={styles.list}>
      {rows}
      {luma.length > 0 && <LumaRow organisation={organisation} answers={luma} />}
    </ul>
  );
}
