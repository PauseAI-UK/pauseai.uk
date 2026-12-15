import { localeOf, type Organisation } from "@/lib/organisations";
import { byChannel } from "@/lib/providers";
import type { MailingGroup } from "@/lib/mailings/groups";
import type { BroadcastSummary } from "@/lib/broadcasts/pages.server";
import { textSender } from "@/lib/broadcasts/broadcasts";
import MailingsOverview, { type OverviewLook, type Sentence } from "../mailings/MailingsOverview";
import { lastDay } from "@/lib/broadcasts/rolling";
import { shortDay } from "@/lib/calendar-days";
import Tag from "@/components/ui/Tag";
import TwoVariants from "./TwoVariants";
import { BroadcastChannelMark, broadcastCounts, pauseInBrief } from "./BroadcastView";
import { broadcastsCopy } from "@/lib/broadcasts/copy";

const copy = broadcastsCopy.broadcastPages;

const words = copy.standing;

/**
 * Where a broadcast stands, where it has more to say than a mailing: its
 * template with WhatsApp, a draft's or one scheduled's, before its time or
 * after; approved by it, or rejected; stopped by itself, and why, and
 * how many of how many went; or sending with nothing going out for now,
 * which its bar says in place of that it's sending; or, rolling, a draft,
 * starting at the next run, how many it has sent so far, or ended.
 */
function sentence(b: BroadcastSummary): Sentence | undefined {
  if (b.state === "sending" && b.pause) return { tone: "grey", text: copy.paused.bar(b.sent + b.failed, b.to) };
  if (b.afterDays !== null) {
    const words = copy.rolling;
    if (b.state === "draft") return { tone: "grey", text: words.draft(b.to) };
    if (b.state === "scheduled") return { tone: "blue", text: words.startsNext };
    if (b.state === "sending") return { tone: "blue", text: words.soFar(b.sent) };
    if (b.state === "sent") return { tone: "grey", text: words.ended(b.sent) };
  }
  if (b.state === "draft" && b.rejected) return { tone: "red", text: words.rejected };
  if ((b.state === "draft" || b.state === "scheduled") && b.waiting) return { tone: "blue", text: words.waiting };
  if (b.state === "draft" && b.approved) return { tone: "green", text: words.approved(b.to) };
  if (b.state === "cancelled" && b.gaveUp) return { tone: "red", text: words.gaveUp[b.waitReason!]!(b.sent, b.to) };
  return undefined;
}

const LOOK = (organisation: Organisation): OverviewLook<BroadcastSummary> => ({
  base: "/staff/supporters/broadcasts",
  counts: broadcastCounts,
  sentence,
  // Waiting for WhatsApp's approval, its sentence says so, as it does before its time.
  paused: (broadcast) =>
    broadcast.pause && !(broadcast.pause.kind === "waiting" && broadcast.pause.reason === "approval")
      ? pauseInBrief(broadcast.pause, organisation)
      : undefined,
  // One stopped didn't reach those it never sent to, which isn't fine, as it is for those who'd opted out.
  notFine: (broadcast) => (broadcast.state === "cancelled" ? ["not-sent"] : []),
  untitled: copy.untitled,
  none: copy.none,
  mark: (broadcast) => <BroadcastChannelMark channel={broadcast.channel} />,
  // Beside its title: that it's rolling, whatever its state, and that it's on a template with two variants.
  after: (broadcast) =>
    (broadcast.afterDays !== null || broadcast.variantFor) && (
      <>
        {broadcast.afterDays !== null && <Tag tone="blue">{copy.rolling.name}</Tag>}
        {broadcast.variantFor && <TwoVariants who={broadcast.variantFor} />}
      </>
    ),
  // A rolling one says so where others say when they go: till its last day, or, scheduled, that it starts next run.
  going: (broadcast) =>
    broadcast.afterDays === null
      ? undefined
      : {
          word: copy.rolling.name,
          till:
            broadcast.state === "scheduled"
              ? copy.rolling.atNextRun
              : broadcast.endsAt
                ? copy.rolling.untilDay(shortDay(lastDay(broadcast.endsAt, organisation), localeOf(organisation)))
                : copy.rolling.untilStopped,
        },
  // A rolling one has no end to measure how far it's got against: it says how many it has sent.
  barless: (broadcast) => broadcast.afterDays !== null,
  // The channel's word alone, as the mark beside it is its picture.
  lead: (broadcast) => copy.channels[broadcast.channel],
  // A text's number, which isn't an address to put in <>.
  from: (broadcast) =>
    byChannel<() => string | undefined>(broadcast.channel, {
      email: () => undefined,
      text: () => textSender(broadcast.fromName!, broadcast.sentFrom!, organisation.country),
    })(),
});

/** The list of broadcasts, emails and texts together, as the list of mailings is, each row with its channel. */
export default function BroadcastsOverview({
  groups,
  now,
  organisation,
}: {
  groups: MailingGroup<BroadcastSummary>[];
  now: string;
  organisation: Organisation;
}) {
  return <MailingsOverview organisation={organisation} groups={groups} now={now} look={LOOK(organisation)} />;
}
