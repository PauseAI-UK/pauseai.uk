"use server";

// The Server Actions that start a broadcast from the supporters list, or an
// event's page, and keep the list's filter for a draft. Each is a public
// endpoint, so each calls requireStaff() before anything else
// (tests/checks/staff-auth.test.ts), and asks for the supporters permission.
// Apart from the rest of the broadcast pages' actions (./actions.ts), which
// send and answer, so that the list doesn't reach what sends.
import { staffHref } from "@/lib/staff-links";
import { refreshStaff } from "../ui/refresh-staff";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/accounts/auth.server";
import type { BroadcastChannel } from "@/lib/broadcasts/broadcasts";
import { changeBroadcastFilter, createBroadcastDraft } from "@/lib/broadcasts/new-draft.server";
import { filtersPath, type Params } from "@/lib/list-params";
import { ownNumber } from "@/lib/staff-forms";
import { storedFilter } from "@/lib/stored-filters";
import { SUPPORTERS_LIST } from "@/lib/supporters/supporters-list";
import { pageOf } from "./paths";

/** The form's fields, as the supporters list's parameters that choose who. */
function whoFrom(form: FormData): Params {
  const params: Record<string, string[]> = {};
  for (const [name, value] of form.entries()) {
    if (typeof value === "string") (params[name] ??= []).push(value);
  }
  return storedFilter(SUPPORTERS_LIST, params).params;
}

/**
 * The channel of the event message a form asks for, in its `going`, which
 * the form fills in itself: none without it, and thrown when it's no
 * channel, as that's a bug in the form or a request made up.
 */
function goingFrom(form: FormData): BroadcastChannel | undefined {
  const going = form.get("going");
  if (going === null || going === "email" || going === "text") return going ?? undefined;
  throw new Error("A new broadcast's form came with a channel that's none of ours");
}

/**
 * Makes a draft to everyone the form's filter finds, and opens it; with no
 * Consent filter answered yes, back to the list. With the form's `going` a
 * channel, as an event's page sends, an event message by it to those going
 * to the filter's events.
 */
export async function newBroadcast(form: FormData): Promise<never> {
  const { email } = await requireStaff("supporters/broadcasts");
  const params = whoFrom(form);
  const id = await createBroadcastDraft(email, params, goingFrom(form));
  if (!id) redirect(filtersPath(staffHref.supporters, params));
  refreshStaff();
  redirect(pageOf(id));
}

/**
 * Keeps the form's filter for draft `id`, and goes back to it, which shows
 * how it stands if it's no longer a draft to keep one for.
 */
export async function keepFilterForBroadcast(id: number, form: FormData): Promise<never> {
  await requireStaff("supporters/broadcasts");
  await changeBroadcastFilter(ownNumber(id, "its ID"), whoFrom(form));
  refreshStaff();
  redirect(pageOf(id));
}
