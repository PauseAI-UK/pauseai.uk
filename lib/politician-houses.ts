// The parliaments whose members the site keeps, and their houses, each
// saying what it is in one entry. A body is a parliament with a list of its
// members, which an import reads; a house is where a politician sits, one
// of a body's or of none. What a body is beyond its name is its definition
// (lib/politicians/bodies.ts) and its import's own steps
// (lib/politicians/body-imports.server.ts), and the words for each are
// politicians' (lib/politicians/copy.ts), every one a table keyed by these
// names, so a new house or body is refused by the types until each has its
// entry.
//
// The houses and the bodies are each a category (docs/code-structure.md,
// "Kinds of a thing"), so no code compares one with its name: it reads what
// it needs from the entry (tests/checks/politician-houses.test.ts). This
// file is below every feature, as letters reads a house's addresses and its
// shared inbox, and may not use politicians.

/** The bodies whose lists the imports read. Parliament's has two houses, with one ID for a member of either. */
export const BODIES = ["parliament", "scottish-parliament", "senedd", "ni-assembly"] as const;
export type Body = (typeof BODIES)[number];

/** The houses a politician can be in. */
export const HOUSES = ["commons", "lords", "scottish-parliament", "senedd", "ni-assembly", "other"] as const;
export type House = (typeof HOUSES)[number];

export function isHouse(value: string): value is House {
  return (HOUSES as readonly string[]).includes(value);
}

/** How a house's members' addresses at their parliament are written. */
export type AddressForm = {
  /** The parliament's own domains: an address on one, or on a subdomain of one, is the parliament's, whoever's it is. */
  domains: readonly string[];
  /** The domain its members' own addresses are on. */
  membersAt: string;
  /** The word after a member's name in an address of theirs: "mp", as in meg.hillier.mp@. */
  mark: string;
  /** Whether a name is a member's only with a mark, as the parliament's staff have first.last@ too. */
  markNeeded: boolean;
};

/** What a house is. Every field is required: one with nothing to say says null, or false. */
export type HouseDefinition = {
  /** The body whose list its members come from, or null for a house no import reads. */
  body: Body | null;
  /** The letters after a member's name, in each language the house writes them. */
  letters: readonly string[];
  /** Whether its members are peers, whose name is their title: no honour before it changes how they're written to. */
  peers: boolean;
  /**
   * What a seat is there: a place with one member, so it says who they
   * are; a place its members share, or one staff give; or null, where no
   * one has one.
   */
  seat: "one-member" | "shared" | null;
  /** Whether a postcode finds its member, so a seat's name has to be the official one (lib/politicians/constituencies.ts). */
  byPostcode: boolean;
  /** How its members' addresses at their parliament are written, or null where their names make none. */
  addressForm: AddressForm | null;
  /**
   * The inbox its members share, which forwards a message to the member it
   * names, or null. No one's own, so never a politician's email or one of
   * their addresses, which a check constraint on each table also refuses
   * (migration 0124).
   */
  sharedInbox: string | null;
};

export const HOUSE_DEFINITIONS = {
  commons: {
    body: "parliament",
    letters: ["MP"],
    peers: false,
    seat: "one-member",
    byPostcode: true,
    addressForm: { domains: ["parliament.uk"], membersAt: "parliament.uk", mark: "mp", markNeeded: true },
    sharedInbox: null,
  },
  lords: {
    body: "parliament",
    letters: [],
    peers: true,
    seat: null,
    byPostcode: false,
    // A peer's name makes no address: most list only the shared inbox.
    addressForm: null,
    sharedInbox: "contactholmember@parliament.uk",
  },
  "scottish-parliament": {
    body: "scottish-parliament",
    letters: ["MSP"],
    peers: false,
    // A constituency has one member, a region several.
    seat: "shared",
    byPostcode: false,
    addressForm: { domains: ["parliament.scot"], membersAt: "parliament.scot", mark: "msp", markNeeded: true },
    sharedInbox: null,
  },
  senedd: {
    body: "senedd",
    // Member of the Senedd, and Aelod o'r Senedd.
    letters: ["MS", "AS"],
    peers: false,
    seat: "shared",
    byPostcode: false,
    addressForm: {
      domains: ["senedd.wales", "senedd.cymru"],
      membersAt: "senedd.wales",
      mark: "ms",
      markNeeded: false,
    },
    sharedInbox: null,
  },
  "ni-assembly": {
    body: "ni-assembly",
    letters: ["MLA"],
    peers: false,
    seat: "shared",
    byPostcode: false,
    addressForm: {
      domains: ["niassembly.gov.uk"],
      membersAt: "mla.niassembly.gov.uk",
      mark: "mla",
      markNeeded: false,
    },
    sharedInbox: null,
  },
  other: {
    body: null,
    letters: [],
    peers: false,
    seat: "shared",
    byPostcode: false,
    addressForm: null,
    sharedInbox: null,
  },
} as const satisfies Record<House, HouseDefinition>;

/** A house's definition, as every house's is typed: HOUSE_DEFINITIONS[house] is typed as that one house's own. */
export function houseDefinition(house: House): HouseDefinition {
  return HOUSE_DEFINITIONS[house];
}

/** The houses whose definition `is` true of, in HOUSES' order. */
export function housesWhere(is: (definition: HouseDefinition) => boolean): House[] {
  return HOUSES.filter((house) => is(houseDefinition(house)));
}

/** A body's houses. */
export function housesOf(body: Body): House[] {
  return housesWhere((definition) => definition.body === body);
}

/** A value for each body, by its name. */
export function byBody<T>(of: (body: Body) => T): Record<Body, T> {
  return Object.fromEntries(BODIES.map((body) => [body, of(body)])) as Record<Body, T>;
}

/** Each address form there is, a house's each. */
export const ADDRESS_FORMS: readonly AddressForm[] = HOUSES.flatMap(
  (house) => houseDefinition(house).addressForm ?? [],
);

/** Each inbox a house's members share. */
export const SHARED_INBOXES: readonly string[] = HOUSES.flatMap((house) => houseDefinition(house).sharedInbox ?? []);

/**
 * SQL for `column`, a politician's house, being one of `houses`, written
 * out as text, so that a query's plan can use an index kept for those
 * houses alone (politicians_commons_constituency). A house's name is its
 * own letters and hyphens, so nothing in it needs escaping.
 */
export function houseIsSql(column: string, houses: readonly House[]): string {
  return `${column} IN (${houses.map((house) => `'${house}'`).join(", ")})`;
}
