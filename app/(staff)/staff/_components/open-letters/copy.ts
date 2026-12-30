import type { SignerRole } from "@/lib/open-letters/open-letters";

/** The open letters' words on the staff pages. */
export const openLettersCopy = {
  title: "Open letters signed",
  columns: { at: "Signed", letter: "Letter", role: "As", college: "College", shown: "Name on the page" },
  roles: {
    undergraduate: "Undergraduate",
    postgraduate: "Postgraduate",
    staff: "Staff",
    alumni: "Alumni",
  } satisfies Record<SignerRole, string>,
  noCollege: "None",
  shown: "Shown",
  notShown: "Not shown",
};
