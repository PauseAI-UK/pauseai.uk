// KeyCard in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import type { KeyView } from "@/lib/keys/checks.server";
import StaffPage from "../ui/StaffPage";
import { KeyCardExample } from "./KeyCard.gallery.client";

const AT = new Date("2026-12-09T14:30:00Z");
const PASTED = { from: "pasted", by: "jo@pauseai.uk", at: AT } as const;

/** Luma's card with its API key's `luma` and its webhook secret's `webhook`, for a variant to render. */
function card(luma: Omit<KeyView, "service">, webhook: Omit<KeyView, "service">) {
  return function LumaCard() {
    return (
      <StaffPage as="div">
        <KeyCardExample
          views={[
            { service: "luma", ...luma },
            { service: "luma-webhook", ...webhook },
          ]}
        />
      </StaffPage>
    );
  };
}

export const keyCardGallery: Example[] = [
  {
    name: "KeyCard",
    file: "app/(staff)/staff/_components/keys/KeyCard.tsx",
    variants: [
      {
        label: "Both keys pasted, and Luma names the calendar",
        render: card(
          {
            source: PASTED,
            check: {
              works: true,
              said: "AI Treaty Now",
              link: "https://luma.com/aitreaty.now",
              manage: "https://luma.com/calendar/manage/cal-1",
            },
          },
          { source: PASTED },
        ),
      },
      {
        label: "Both from Netlify's environment, till they're pasted",
        render: card(
          {
            source: { from: "environment" },
            check: {
              works: true,
              said: "PauseAI UK",
              link: "https://luma.com/pauseai",
              manage: "https://luma.com/calendar/manage/cal-1",
            },
          },
          { source: { from: "environment" } },
        ),
      },
      { label: "No keys yet", render: card({ source: { from: "none" } }, { source: { from: "none" } }) },
      {
        label: "A key Luma refuses",
        render: card({ source: PASTED, check: { works: false, kind: "unauthorised" } }, { source: { from: "none" } }),
      },
      {
        label: "Luma too busy to say",
        render: card({ source: PASTED, check: { works: false, kind: "rate-limited" } }, { source: PASTED }),
      },
      {
        label: "Luma not answering",
        render: card({ source: PASTED, check: { works: false, kind: "unreachable" } }, { source: PASTED }),
      },
    ],
  },
];
