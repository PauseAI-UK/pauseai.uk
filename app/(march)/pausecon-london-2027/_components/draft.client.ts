import "client-only";
import type { PauseConDay } from "@/lib/conferences/pausecon-london-2027";

// PauseCon's sign-up form as far as someone has filled it in, kept in
// sessionStorage as they go, so a reload, or coming back from the march's
// page, finds it as it was. It's the tab's alone, gone when the tab closes,
// and removed once the form is sent.

const KEY = "pausecon-london-2027-sign-up";

/** The fields typed into, by name. */
export const TYPED_FIELDS = [
  "name",
  "email",
  "phone",
  "postcode",
  "address",
  "access",
  "involved",
  "concerned",
  "why",
] as const;
export type TypedField = (typeof TYPED_FIELDS)[number];

/** A yes or no, or neither yet. */
export type Choice = "yes" | "no" | "";

/** The form, part filled in: the days ticked, each yes or no, each box, and what's typed. */
export type SignUpDraft = {
  days: PauseConDay[];
  bed: Choice;
  uk: Choice;
  adult: Choice;
  conduct: boolean;
  march: boolean;
  consent: boolean;
  typed: Record<TypedField, string>;
};

/** Keeps the form as it is. A browser that won't store it loses nothing but this. */
export function saveSignUpDraft(draft: SignUpDraft): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // The browser won't store anything: the form still works, without being kept.
  }
}

/** The form as it was kept, if it was, and is one: anything else kept under its name is ignored. */
export function readSignUpDraft(): SignUpDraft | null {
  try {
    const kept: Partial<SignUpDraft> | null = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return kept && Array.isArray(kept.days) && typeof kept.typed === "object" ? (kept as SignUpDraft) : null;
  } catch {
    return null;
  }
}

/** Removes what was kept, once the form is sent. */
export function clearSignUpDraft(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept in a browser that won't store anything.
  }
}
