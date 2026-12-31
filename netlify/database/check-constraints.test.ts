import type { AnswerStatus } from "@/lib/broadcasts/answers.server";
import { expect, it } from "vitest";
import { ASK_STATUSES } from "@/lib/asks/asks";
import { CAMPAIGN_KINDS } from "@/lib/campaign-kinds";
import { CHANNELS as CONTACT_CHANNELS, TOPICS, WAYS, type Topic } from "@/lib/supporters/contact-permissions";
import { ERROR_KINDS } from "@/lib/oversight/error-key";
import { IMPORT_JOBS } from "@/lib/import-runs";
import type { ImportRunStatus } from "@/lib/import-run-types";
import { LETTER_KINDS, RECORDED_LETTER_EVENTS, RELAY_STATUSES, SUPPORTER_COPY_STATES } from "@/lib/letters/status";
import { NATIONS } from "@/lib/politicians/filters";
import { query, queryAsOwner } from "@/lib/server/db.server";
import type { Backend, ProblemKind } from "@/lib/email/email.server";
import { PURPOSES } from "@/lib/email/purposes";
import { SEND_OUTCOMES } from "@/lib/email/send-outcomes";
import type { EntryLuma } from "@/lib/supporters/form-entries.server";
import { SIGNER_ROLES } from "@/lib/open-letters/open-letters";
import { FORM_NAMES } from "@/lib/supporters/forms";
import type { ImportList } from "@/lib/events/luma-import.server";
import { GUEST_STATUSES } from "@/lib/events/guests";
import { BED_STATES } from "@/lib/conferences/conferences";
import type { MailingState } from "@/lib/mailings/drafts.server";
import { MAILING_AUDIENCES } from "@/lib/mailings/audiences";
import type { SkipReason } from "@/lib/letters/copy-states";
import type { WhatsAppVariant } from "@/lib/broadcasts/written.server";
import type { AddressSource } from "@/lib/politicians/aliases.server";
import type { OptOutSource } from "@/lib/supporters/opt-outs.server";
import { OPT_OUT_LISTS } from "@/lib/supporters/opt-out-lists";
import type { BroadcastReply } from "@/lib/broadcasts/replies.server";
import { AFTER_WHATS } from "@/lib/broadcasts/rolling";
import { CHANNELS, PROVIDER_NAMES } from "@/lib/providers";
import { COPY_EVENTS, COPY_SKIP_REASONS, COPY_STATUSES, STOP_REASONS } from "@/lib/broadcasts/statuses";
import {
  INTENTS,
  LIST_STATUSES,
  type SubscriptionEvent,
  type SubscriptionResult,
} from "@/lib/server/outside-services/civicrm.server";
import type { CalendarEvent } from "@/lib/server/outside-services/luma-calendar.server";
import { HOUSES, PERSON_STATUSES } from "@/lib/politicians/filters";
import type { SignupUploadPerson } from "@/lib/supporters/signup-uploads.server";
import { SIGNUP_KINDS } from "@/lib/supporters/signup-csv";
import type { TextHeader } from "@/lib/broadcasts/text-parts";
import { PICTURE_TYPES } from "@/lib/broadcasts/text-pictures.server";
import { COVERAGE_STATES, LEANS, MEDIA } from "@/lib/press/coverage";
import { SOURCE_KINDS } from "@/lib/press/sources";
import { FIND_STATES } from "@/lib/press/finds";
import { ORGS, VERDICTS } from "@/lib/press/review";
import { WAITING_STATES } from "@/lib/broadcasts/waiting-room";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import type { WatchReason } from "@/lib/notifications/watchers";
import { NOTIFICATION_KINDS } from "@/lib/notifications/kinds";

// A column whose CHECK lists the values it allows lists them in TypeScript
// too, so a value added to one and not the other fails here rather than when
// a row is written. A CHECK that does more than list one column's values
// (letters_status_check, say) isn't compared.

/**
 * Every value of the union T, as a list, which the type checker holds to T:
 * a value T hasn't got, or one of T's left out, fails `npm run typecheck`.
 * For the columns whose values TypeScript has as a type but no constant.
 */
function every<T extends string>() {
  return <const L extends readonly T[]>(
    list: L & ([Exclude<T, L[number]>] extends [never] ? unknown : { missing: Exclude<T, L[number]> }),
  ) => list;
}

/** Each `table.column` and the TypeScript that lists its values. */
const LISTED: Record<string, readonly string[]> = {
  "ask_kind_statuses.kind": Object.keys(ASK_STATUSES),
  "asks.kind": Object.keys(ASK_STATUSES),
  "campaigns.kind": Object.keys(CAMPAIGN_KINDS),
  "email_problems.kind": every<ProblemKind>()(["hard", "soft", "complaint", "hold"]),
  "conference_signups.bed": BED_STATES,
  "civicrm_contacts.intent": INTENTS,
  "civicrm_contacts.newsletter": LIST_STATUSES,
  "civicrm_contacts.volunteer_updates": LIST_STATUSES,
  "email_sends.backend": every<Backend["name"]>()(["postmark", "gmail"]),
  "email_sends.purpose": Object.keys(PURPOSES),
  "email_sends.outcome": SEND_OUTCOMES,
  "preference_choices.way": WAYS,
  "preference_choices.topic": every<Topic | "bulk">()(["newsletter", "events", "volunteering", "bulk"]),
  "errors_seen.kind": ERROR_KINDS,
  "form_entry_luma.status": every<EntryLuma["status"]>()(["added", "skipped", "not-configured", "failed"]),
  "import_runs.job": IMPORT_JOBS,
  "import_runs.status": every<ImportRunStatus>()(["ok", "failed", "unchanged", "held", "applied", "discarded"]),
  "letter_events.status": RECORDED_LETTER_EVENTS,
  "letter_relays.status": RELAY_STATUSES,
  "letters.kind": LETTER_KINDS,
  "letters_from_supporters.copy_state": SUPPORTER_COPY_STATES,
  "letters_from_pauseai.skip_reason": every<SkipReason>()(["blocked", "left-office", "no-email"]),
  "luma_events.access": every<CalendarEvent["access"]>()(["manage", "view"]),
  "luma_events.location_visibility": every<CalendarEvent["locationVisibility"]>()(["public", "guests-only"]),
  "luma_events.visibility": every<CalendarEvent["visibility"]>()(["public", "members-only", "private"]),
  "luma_guests.approval_status": GUEST_STATUSES,
  "luma_import_state.list": every<ImportList>()(["events", "contacts"]),
  "mailings.audience": MAILING_AUDIENCES,
  "mailings.channel": CHANNELS,
  "mailings.state": every<MailingState>()(["draft", "scheduled", "sending", "sent", "cancelled"]),
  "mailings.topic": TOPICS,
  "watchers.why": every<WatchReason>()([
    "created",
    "submitted",
    "scheduled",
    "answered",
    "published",
    "decided",
    "pressed watch",
  ]),
  "mailings.also_topics": TOPICS,
  "whatsapp_template_variants.status": every<WhatsAppVariant["status"]>()([
    "draft",
    "approved",
    "pending",
    "rejected",
    "paused",
    "disabled",
    "deleted",
  ]),
  "whatsapp_template_variants.category": every<NonNullable<WhatsAppVariant["category"]>>()([
    "MARKETING",
    "UTILITY",
    "AUTHENTICATION",
  ]),
  "notable_people.status": PERSON_STATUSES,
  // How a notification ended (lib/email/notify.server.ts): done, by what finished it, or dismissed, as news.
  "notifications.ended_how": ["dismissed", "done"],
  "open_letter_requests.role": SIGNER_ROLES,
  "open_letter_signatures.role": SIGNER_ROLES,
  "opt_outs.way": WAYS,
  "supporter_links.matched_by": CONTACT_CHANNELS,
  "opt_outs.list": Object.keys(OPT_OUT_LISTS),
  "opt_outs.source": every<OptOutSource>()([
    "luma-webhook",
    "luma-contacts",
    "civicrm",
    "link",
    "list-unsubscribe",
    "postmark-complaint",
    "reply",
    "staff",
    "preferences",
    "civicrm-check",
    "whatsapp",
  ]),
  "broadcast_replies.outcome": every<NonNullable<BroadcastReply["outcome"]>>()(["opted-out", "nothing", "answered"]),
  "broadcast_message_events.kind": COPY_EVENTS,
  "broadcast_messages.skip_reason": COPY_SKIP_REASONS,
  "broadcast_messages.status": COPY_STATUSES,
  "broadcast_answers.status": every<AnswerStatus>()(["sending", "sent"]),
  "mailings.wait_reason": STOP_REASONS,
  "mailings.provider": PROVIDER_NAMES,
  "mailings.after_what": AFTER_WHATS,
  "civicrm_updates.change": every<SubscriptionEvent["change"]>()([
    "unsubscribe",
    "resubscribe",
    "no_bulk_email",
    "allow_bulk_email",
    "do_not_sms",
    "do_not_phone",
  ]),
  "civicrm_updates.list": every<NonNullable<SubscriptionEvent["list"]>>()(["newsletter", "volunteer_updates"]),
  "civicrm_updates.status": every<SubscriptionResult["status"]>()(["accepted", "refused", "invalid"]),
  "politician_addresses.source": every<AddressSource>()(["parliament", "office", "staff", "rejected"]),
  "politicians.country": NATIONS,
  "politicians.house": HOUSES,
  "press_coverage.medium": MEDIA,
  "press_coverage.state": COVERAGE_STATES,
  "press_finds.medium": MEDIA,
  "press_sources.kind": SOURCE_KINDS,
  "press_finds.org": ORGS,
  "press_finds.state": FIND_STATES,
  "press_finds.verdict": VERDICTS,
  "press_outlets.lean": LEANS,
  "signup_upload_entries.known": every<NonNullable<SignupUploadPerson["known"]>>()(["email", "mobile"]),
  "signup_upload_entries.luma": every<NonNullable<SignupUploadPerson["luma"]>>()([
    "going",
    "added",
    "skipped",
    "failed",
    "not-configured",
  ]),
  "signup_uploads.kind": SIGNUP_KINDS,
  "whatsapp_template_variants.header": every<TextHeader>()(["location", "image"]),
  "broadcast_headers.variant": ["default", "conditional"],
  "text_pictures.content_type": PICTURE_TYPES,
  "waiting_room.state": WAITING_STATES,
  "notifications.kind": Object.keys(NOTIFICATION_KINDS),
};

/** The values a CHECK lists for its column: `col = ANY (ARRAY[…])`, as Postgres writes `col IN (…)`, or `col <@ ARRAY[…]` for an array. */
const LIST_CHECK = /^CHECK \(\((\w+) (?:= ANY \(|<@ )ARRAY\[([^\]]*)\]\)+$/;

describeWithDatabase("the CHECKs that list a column's values", () => {
  useTestDatabase();

  it("list the values TypeScript does", async () => {
    const checks = await query<{ table: string; definition: string }>(
      `SELECT conrelid::regclass::text AS table, pg_get_constraintdef(oid) AS definition
       FROM pg_constraint WHERE contype = 'c' AND conrelid <> 0`,
    );
    const inDatabase: Record<string, string[]> = {};
    for (const { table, definition } of checks) {
      const list = definition.match(LIST_CHECK);
      if (!list) continue;
      inDatabase[`${table}.${list[1]}`] = [...list[2].matchAll(/'((?:[^']|'')*)'::text/g)]
        .map(([, value]) => value.replace(/''/g, "'"))
        .sort();
    }
    const inTypeScript = Object.fromEntries(
      Object.entries(LISTED).map(([column, values]) => [column, [...values].sort()]),
    );
    expect(inDatabase).toEqual(inTypeScript);
  });

  // A form's words are in the code and what its yes means in its row, so a form in one and not the other would
  // have entries with no words, or words with no entries.
  it("has a row of forms for each form the code lists, whichever organisation's it is", async () => {
    const rows = await queryAsOwner<{ form: string }>("SELECT DISTINCT form FROM forms ORDER BY form");
    expect(rows.map((row) => row.form)).toEqual([...FORM_NAMES].sort());
  });

  // So a yes means the same whichever of the names a sign-up for the March to Freeze AI is kept under.
  it("gives march-freeze's row for each organisation what its older form's says", async () => {
    const meaning = (forms: string) =>
      queryAsOwner(
        `SELECT org_id, to_jsonb(forms) - 'form' AS means FROM forms WHERE (form, org_id) IN (${forms}) ORDER BY org_id`,
      );
    const older = await meaning("('march-2027-04', 1), ('march-2027-02', 2)");
    expect(older).toHaveLength(2);
    expect(await meaning("('march-freeze', 1), ('march-freeze', 2)")).toEqual(older);
  });
});
