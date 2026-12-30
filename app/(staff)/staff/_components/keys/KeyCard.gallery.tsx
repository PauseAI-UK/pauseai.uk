// KeyCard in the component gallery (app/(sites)/pauseai-uk/(tools)/gallery/), in the staff admin group
// (app/(sites)/pauseai-uk/(tools)/gallery/_examples/staff-admin.tsx).
import { ALLIANCE_HOST } from "@/lib/site-hosts";
import type { Example } from "@/app/(sites)/pauseai-uk/(tools)/gallery/_components/types";
import type { KeyCardData, KeyView, SetupLine } from "@/lib/keys/checks.server";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";
import StaffPage from "../ui/StaffPage";
import { KeyCardExample } from "./KeyCard.gallery.client";

const AT = new Date("2026-12-09T14:30:00Z");
const PASTED = { from: "pasted", by: "jo@pauseai.uk", at: AT } as const;

/**
 * Luma's card with its API key's `luma`, its webhook secret's `webhook`,
 * and its webhook's setup, `setup`, for a variant to render.
 */
function card(luma: Omit<KeyView, "service">, webhook: Omit<KeyView, "service">, setup: SetupLine[] = []) {
  return function LumaCard() {
    return (
      <StaffPage as="div">
        <KeyCardExample
          card={{
            outside: "luma",
            views: [
              { service: "luma", ...luma },
              { service: "luma-webhook", ...webhook },
            ],
            setup,
            made: [],
          }}
        />
      </StaffPage>
    );
  };
}

/** Luma naming the key's calendar. */
const CALENDAR = { works: true, said: "March to Freeze AI", link: "https://luma.com/marchtofreezeai" } as const;

/** A made webhook password, as the site makes one. */
const MADE = "postmark:Xq3v9LrT2pWz8sKd4mNb6hJc";

/** Every part of Postmark's setup as the site needs it. */
const SET_UP: SetupLine[] = [
  { check: "outbound", problem: null, records: [], setUp: null },
  { check: "broadcast", problem: null, records: [], setUp: null },
  { check: "unsubscribes", problem: null, records: [], setUp: null },
  { check: "outbound-webhook", problem: null, records: [], setUp: null },
  { check: "broadcast-webhook", problem: null, records: [], setUp: null },
];

/** Postmark's card at March to Freeze AI, its server token as `token` says, and its setup as `setup`. */
function postmarkCard(token: Omit<KeyView, "service">, setup: SetupLine[]) {
  const card: KeyCardData = {
    outside: "postmark",
    views: [
      { service: "postmark", ...token },
      { service: "postmark-webhook", source: { ...PASTED, by: "admin@pauseai.uk" } },
    ],
    setup,
    made: [{ service: "postmark-webhook", key: MADE }],
  };
  return function PostmarkCard() {
    return (
      <StaffPage as="div">
        <KeyCardExample card={card} organisation={ALLIANCE_ORGANISATION} />
      </StaffPage>
    );
  };
}

/** Postmark's server, as it names itself, with its page there. */
const SERVER = {
  works: true,
  said: `${ALLIANCE_HOST} website`,
  link: "https://account.postmarkapp.com/servers/2/streams",
} as const;

export const keyCardGallery: Example[] = [
  {
    name: "KeyCard",
    file: "app/(staff)/staff/_components/keys/KeyCard.tsx",
    variants: [
      {
        label: "Luma names the key's calendar, its webhook set up",
        render: card({ source: PASTED, check: CALENDAR }, { source: PASTED }, [
          { check: "luma-webhook", problem: null, records: [], setUp: null },
        ]),
      },
      {
        label: "Luma's calendar with no webhook to the site yet, for the site to set up",
        render: card({ source: PASTED, check: CALENDAR }, { source: { from: "none" } }, [
          { check: "luma-webhook", problem: "none", records: [], setUp: "luma-webhook" },
        ]),
      },
      {
        label: "Luma's webhook signing with another secret",
        render: card({ source: PASTED, check: CALENDAR }, { source: PASTED }, [
          { check: "luma-webhook", problem: "secret", records: [], setUp: "luma-webhook" },
        ]),
      },
      {
        label: "Luma's webhook not sending unsubscribes",
        render: card({ source: PASTED, check: CALENDAR }, { source: PASTED }, [
          { check: "luma-webhook", problem: "records", records: ["calendar.person.unsubscribed"], setUp: null },
        ]),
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
        label: "Luma answering with something the site can't read",
        render: card({ source: PASTED, check: { works: false, kind: "unreadable" } }, { source: PASTED }),
      },
      {
        label: "Luma not answering",
        render: card({ source: PASTED, check: { works: false, kind: "unreachable" } }, { source: PASTED }),
      },
      { label: "Postmark with no server token yet", render: postmarkCard({ source: { from: "none" } }, []) },
      {
        label: "Postmark's server, with its webhooks still to add",
        render: postmarkCard({ source: PASTED, check: SERVER }, [
          ...SET_UP.slice(0, 3),
          { check: "outbound-webhook", problem: "none", records: [], setUp: null },
          { check: "broadcast-webhook", problem: "records", records: ["Delivery"], setUp: null },
        ]),
      },
      {
        label: "Postmark's server, a webhook with an old password, and unsubscribes not left to the site",
        render: postmarkCard({ source: PASTED, check: SERVER }, [
          ...SET_UP.slice(0, 2),
          { check: "unsubscribes", problem: "not-custom", records: [], setUp: null },
          { check: "outbound-webhook", problem: "password", records: [], setUp: null },
          SET_UP[4],
        ]),
      },
      { label: "Postmark's server, all set up", render: postmarkCard({ source: PASTED, check: SERVER }, SET_UP) },
    ],
  },
];
