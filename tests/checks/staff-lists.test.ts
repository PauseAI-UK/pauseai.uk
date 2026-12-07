import { expect, it } from "vitest";
import { ACCOUNTS_LIST } from "@/lib/accounts/list-search";
import { ADDRESSES_TO_FIX_LIST, BLOCKED_ADDRESSES_LIST } from "@/lib/email/list-search";
import { EVENTS_LIST } from "@/lib/events/list-search";
import { ALL_EMAILS_LIST, LETTERS_LIST } from "@/lib/letters/list-search";
import { AUDIT_LOG_LIST, ERRORS_LIST, SENT_EMAILS_LIST } from "@/lib/oversight/list-search";
import { POLITICIANS_LIST } from "@/lib/politicians/list-search";
import { staffPageOf } from "@/lib/staff-sections";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";

// Each staff list is defined in its feature's folder (lib/<feature>/list-search.ts),
// and its page's place in the navigation is the staff frame's
// (lib/staff-sections.ts): the two agree on who may open it.
const LISTS = [
  POLITICIANS_LIST,
  SUPPORTERS_LIST,
  EVENTS_LIST,
  AUDIT_LOG_LIST,
  LETTERS_LIST,
  SENT_EMAILS_LIST,
  ALL_EMAILS_LIST,
  ACCOUNTS_LIST,
  ERRORS_LIST,
  BLOCKED_ADDRESSES_LIST,
  ADDRESSES_TO_FIX_LIST,
];

it("gives each list the permission its page's place in the navigation needs, as its page asks for", () => {
  const wrong = LISTS.filter((list) => list.needs !== (staffPageOf(list.path)?.permission ?? "account"));
  expect(wrong.map((list) => list.path)).toEqual([]);
});
