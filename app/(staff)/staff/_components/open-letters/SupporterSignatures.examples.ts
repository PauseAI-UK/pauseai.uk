import type { SupporterSignature } from "@/lib/open-letters/records.server";

/** A supporter who signed with their name shown, and one with no college who didn't. */
export const exampleSignatures: SupporterSignature[] = [
  {
    form: "cambridge-open-letter",
    at: new Date("2026-10-14T10:00:00Z"),
    college: "Newnham",
    role: "undergraduate",
    showName: true,
  },
  {
    form: "cambridge-open-letter",
    at: new Date("2026-10-12T10:00:00Z"),
    college: null,
    role: "staff",
    showName: false,
  },
];
