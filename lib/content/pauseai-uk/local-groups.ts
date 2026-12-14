import type { CSSProperties } from "react";
import { PLACE_WORDS } from "./place-words";

/** Every local group with a page, so a page cannot ask for one that does not exist. */
export type LocalGroupName =
  "Scotland" | "Manchester" | "West of England" | "Leicester" | "Cambridge" | "Oxford" | "London";

export type LocalGroup = {
  name: LocalGroupName;
  href: string;
  blurb: string;
  imageSrc: string;
  /** Extra background rules where the default cover crop misses the subject. */
  imageStyle?: CSSProperties;
  /** City centre, used to place the local group's pin on the UK map. */
  lng: number;
  lat: number;
  /** Which side of the map the local group's card sits on in the desktop layout. */
  side: "left" | "right";
  /**
   * Place names that mark a calendar event as this local group's, matched
   * word-bounded against the event name, city and free-text address by
   * filterEventsForGroup in lib/site-events.ts: its place's words
   * (./place-words.ts), which tagging uses too. Add the surrounding county
   * or region where the local group organises beyond its host city there.
   */
  eventMatchers: readonly string[];
  /**
   * The local group's own logo, shown in place of the PauseAI UK logo in the
   * header on its page. Width and height are intrinsic pixels, which
   * next/image needs for the aspect ratio; the display size comes from the
   * .brand-mark CSS (height: 48px; width: auto).
   */
  logo?: { src: string; width: number; height: number };
};

// Sides follow geography — north and west on the left, the southern and
// eastern cluster on the right — so no connector has to cross the map to
// reach its own card. Within each side the cards run north to south.
export const localGroups: LocalGroup[] = [
  {
    name: "Scotland",
    href: "/scotland",
    blurb: "Building momentum with public events and community outreach.",
    imageSrc: "/pauseai-uk/images/documentary-screening/G4W9UyLXwAA9ISl.jpeg",
    lng: -4.2518,
    lat: 55.8642,
    side: "left",
    eventMatchers: PLACE_WORDS.Scotland,
  },
  {
    name: "Manchester",
    href: "/manchester",
    blurb: "New local group bringing AI safety conversations and action to the North West.",
    imageSrc: "/pauseai-uk/images/local-groups/manchester/manchester_public.jpg",
    imageStyle: { backgroundSize: "110% auto", backgroundPosition: "center 22%" },
    lng: -2.2426,
    lat: 53.4808,
    side: "left",
    eventMatchers: PLACE_WORDS.Manchester,
    logo: { src: "/pauseai-uk/images/local-groups/manchester/manchester_logo.png", width: 300, height: 86 },
  },
  {
    name: "West of England",
    href: "/west-of-england",
    blurb: "New local group bringing AI safety conversations and action to Bristol and beyond.",
    imageSrc: "/pauseai-uk/images/local-groups/west-of-england/bristol-launch.jpg",
    lng: -2.5879,
    lat: 51.4545,
    side: "left",
    eventMatchers: PLACE_WORDS["West of England"],
    logo: {
      src: "/pauseai-uk/images/local-groups/west-of-england/west-of-england-rondel.png",
      width: 240,
      height: 240,
    },
  },
  {
    name: "Leicester",
    href: "/leicester",
    blurb: "Growing community taking action locally and online.",
    imageSrc: "/pauseai-uk/images/local-groups/leicester/london-2025-protest.jpg",
    lng: -1.1398,
    lat: 52.6369,
    side: "right",
    eventMatchers: PLACE_WORDS.Leicester,
    logo: {
      src: "/pauseai-uk/images/local-groups/leicester/leicester_logoBanner_tp_tp_darkmode.svg",
      width: 289,
      height: 84,
    },
  },
  {
    name: "Cambridge",
    href: "/cambridge",
    blurb: "Conversations on AI risk with students, researchers, and local residents.",
    imageSrc: "/pauseai-uk/images/local-groups/cambridge/hero.webp",
    lng: 0.1218,
    lat: 52.2053,
    side: "right",
    eventMatchers: PLACE_WORDS.Cambridge,
  },
  {
    name: "Oxford",
    href: "/oxford",
    blurb: "University-driven dialogue on AI risk with researchers and students.",
    imageSrc: "/pauseai-uk/images/local-groups/oxford/PauseAI Oxford.jpg",
    lng: -1.2577,
    lat: 51.752,
    side: "right",
    eventMatchers: PLACE_WORDS.Oxford,
  },
  {
    name: "London",
    href: "/london",
    blurb: "Book launches, letter-writing nights, and regular meetups in central London.",
    imageSrc: "/pauseai-uk/images/letter-writing/G2DG8xBXMAABxmR.jpeg",
    lng: -0.1276,
    lat: 51.5072,
    side: "right",
    eventMatchers: PLACE_WORDS.London,
  },
];
