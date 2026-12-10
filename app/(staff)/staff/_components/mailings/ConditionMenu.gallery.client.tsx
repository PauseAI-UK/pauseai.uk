"use client";

// ConditionMenu's examples, which log the condition chosen (ConditionMenu.gallery.tsx).
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";
import type { MailingChoice } from "@/lib/mailings/fields";
import ConditionMenu from "./ConditionMenu";

/** The ask the levels are of. */
const ASK = "Frontier AI letter";

/**
 * Events many enough to search, as a broadcast offers them; then, in a row
 * of its own, where a reader's MP stands on an ask, each level set in under
 * the one it's among, as the politicians list's Ask filter sets them.
 */
const conditions: MailingChoice[] = [
  {
    id: "event:pausecon",
    label: "registered for “PauseCon London”",
    covers: 41,
    group: "Registered for",
    option: "PauseCon London, 6 Feb 2027",
    searchable: true,
  },
  {
    id: "event:march",
    label: "registered for “March Against AI Extinction”",
    covers: 318,
    group: "Registered for",
    option: "March Against AI Extinction, 21 Nov 2026",
    searchable: true,
  },
  ...[
    ["asked", "Everyone asked", undefined, 20],
    ["invited", "Asked (no reply)", "asked", 8],
    ["replied", "Any reply", "asked", 12],
    ["signed", "Signed", "replied", 9],
    ["declined", "Declined", "replied", 2],
    ["other", "Other reply", "replied", 1],
    ["never", "Never asked", undefined, 380],
  ].map(([level, option, under, covers]) => ({
    id: `frontier-ai-letter:${level}`,
    label: `have an MP in “${ASK}: ${option}”`,
    notLabel: `have an MP, but not in “${ASK}: ${option}”`,
    covers: covers as number,
    among: 400,
    group: ASK,
    parent: "whose MP we asked…",
    option: option as string,
    ...(under && { under: `frontier-ai-letter:${under}` }),
  })),
];

export function ConditionMenuExample({ not = false }: { not?: boolean }) {
  return (
    <Logged>
      {(log) => <ConditionMenu not={not} conditions={conditions} recipients={412} choose={log("choose")} />}
    </Logged>
  );
}
