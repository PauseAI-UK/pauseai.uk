// The lists staff check the site by, the audit log, the send log and the
// errors: each one's page, every parameter its URL takes and its sortable
// columns (defineStaffList, lib/staff-lists.ts), and what its URL's filters
// mean and find. Their filter bars are ./list-filters.ts.
import { among, anyAndNone, notOf, pageNumber, type ParamValue } from "@/lib/list-params";
import { defineStaffList, type SearchOf, type SortOf } from "@/lib/staff-lists";
import { DASHBOARD_WINDOWS, listWindow } from "@/lib/time-windows";
import { oversightCopy } from "./copy";
import type { ChangesFilter } from "./audit-log.server";
import type { SentEmailsFilter } from "./sent-emails.server";

/** The audit log. It's newest first unless another sort is chosen. */
export const AUDIT_LOG_LIST = defineStaffList({
  name: "audit-log",
  path: "/staff/admin/audit-log",
  params: {
    q: "one",
    /** Who did it: a staff email, or "sync". */
    actor: "many",
    /** What they did. */
    action: "many",
    /** Those of the last so many days. */
    when: "one",
    sort: "one",
    dir: "one",
    page: "one",
    /** The saved filter loaded, by ID. */
    saved: "one",
  },
  choosing: { q: "typed", actor: "loaded", action: "loaded", when: DASHBOARD_WINDOWS.map(String) },
  sorts: { columns: { day: "desc", actor: "asc", action: "asc" }, fallback: "day" },
});

export type ChangeSort = SortOf<typeof AUDIT_LOG_LIST>;

/** The audit log's URL, as typed. */
export type ChangesSearch = SearchOf<typeof AUDIT_LOG_LIST.params>;

/** The audit log's filters and sort, each as typed and as applied. */
export function changesSearch(params: Partial<Record<string, ParamValue>>): ChangesSearch & { filter: ChangesFilter } {
  const search = AUDIT_LOG_LIST.read(params);
  const [actors, notActors] = anyAndNone(search.actor, (values) => values);
  const [actions, notActions] = anyAndNone(search.action, (values) => values);
  return {
    ...search,
    filter: {
      search: search.q.trim() || undefined,
      actor: actors,
      action: actions,
      days: listWindow(search.when),
      not: notOf({ actor: notActors, action: notActions }),
      sort: AUDIT_LOG_LIST.sort(search),
      page: pageNumber(search.page),
    },
  };
}

/** What a sent email can lead to, which its Links filter finds. */
export const SENT_EMAIL_LINKS = ["letter", "campaign", "mailing"] as const;

/** The send log. It's newest first unless another sort is chosen. */
export const SENT_EMAILS_LIST = defineStaffList({
  path: "/staff/admin/sent-emails",
  params: {
    q: "one",
    purpose: "many",
    outcome: "many",
    backend: "many",
    link: "many",
    sort: "one",
    dir: "one",
    page: "one",
  },
  choosing: {
    q: "typed",
    purpose: Object.keys(oversightCopy.sentEmails.purposes),
    outcome: Object.keys(oversightCopy.sentEmails.outcomes),
    backend: Object.keys(oversightCopy.sentEmails.backends),
    link: SENT_EMAIL_LINKS,
  },
  sorts: {
    columns: { when: "desc", what: "asc", to: "asc", from: "asc", backend: "asc", subject: "asc", outcome: "asc" },
    fallback: "when",
  },
});

export type SentEmailSort = SortOf<typeof SENT_EMAILS_LIST>;

/** The sent emails' URL filters. */
export type SentEmailsSearch = SearchOf<typeof SENT_EMAILS_LIST.params>;

/** Reads the sent emails' URL. */
export function sentEmailsSearch(params: Partial<Record<string, ParamValue>>): SentEmailsSearch & {
  filter: SentEmailsFilter;
} {
  const search = SENT_EMAILS_LIST.read(params);
  const [purposes, notPurposes] = anyAndNone(search.purpose, (values) => values);
  const [outcomes, notOutcomes] = anyAndNone(search.outcome, (values) => values);
  const [backends, notBackends] = anyAndNone(search.backend, (values) => values);
  const [links, notLinks] = anyAndNone(search.link, (values) => among(values, SENT_EMAIL_LINKS));
  return {
    ...search,
    filter: {
      search: search.q.trim() || undefined,
      sort: SENT_EMAILS_LIST.sort(search),
      purpose: purposes,
      outcome: outcomes,
      backend: backends,
      link: links,
      not: notOf({ purpose: notPurposes, outcome: notOutcomes, backend: notBackends, link: notLinks }),
      page: pageNumber(search.page),
    },
  };
}

/** What has gone wrong on the site (./errors-seen.server.ts). It's the one seen most recently first, with no other sort. */
export const ERRORS_LIST = defineStaffList({
  path: "/staff/admin/errors",
  params: {
    /** "yes" for the Done tab; blank for those to do. */
    done: "one",
    page: "one",
  },
});
