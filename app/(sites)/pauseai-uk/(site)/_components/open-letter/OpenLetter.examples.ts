import type { Signatures } from "@/lib/open-letters/open-letters";

/** Three signatures, two of them named, one with no college. */
export const exampleSignatures: Signatures = {
  count: 3,
  named: [
    { number: 1, name: "Jane Smith", college: "Newnham" },
    { number: 3, name: "Sam Jones", college: null },
  ],
};
