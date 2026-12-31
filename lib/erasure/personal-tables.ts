// Every table that holds something of a supporter: what it holds, how
// erasing them finds their rows, and what it does with them
// (docs/data-protection.md, "Erasure and access"). Erasure builds its
// statements for the tables found by an address from this (erase.server.ts),
// its test erases someone with a row in each and checks each did what it
// says here (personal-tables.test.ts), and tests/checks/personal-tables.test.ts
// fails on a table of the schema that's neither here nor on its list of
// those that hold no one, and on a column or a cascade named here that the
// schema hasn't.

/** How erasure finds a table's rows of one supporter. */
type FoundBy =
  /**
   * A column holds one of their email addresses (`email`), or one of their
   * numbers (`number`): the same column for both where it holds either. For
   * rows deleted or blanked, erasure builds the statement from this.
   */
  | { by: "address"; email: string | null; number: string | null }
  /** The database deletes them with their row of `from`, by the foreign key on `column`. */
  | { by: "cascade"; from: string; column: string }
  /** A statement of its own in erase.server.ts, which finds them as `how` says. */
  | { by: "hand"; how: string }
  /** Nothing looks for them. */
  | { by: "nothing" };

/** What erasure does with rows of theirs. */
export type OnErasure =
  | { rows: "deleted" }
  /** Kept, with these columns set to null. */
  | { rows: "blanked"; columns: readonly string[] }
  /** Kept, with their details taken out of what it holds, as `how` says. */
  | { rows: "rewritten"; how: string }
  /** Kept on purpose, for the reason docs/data-protection.md gives. */
  | { rows: "kept"; why: string }
  /** Left as they are, though nothing says they should be: what stands in the way of reaching them. */
  | { rows: "not reached"; why: string };

/** One table's rows of a supporter. */
export type PersonalRows = {
  /** What of a person it holds. */
  holds: string;
  found: FoundBy;
  onErasure: OnErasure;
  /** Those of their rows it does something else with, and what, each kind once; none when it treats them all alike. */
  except: readonly { which: string; onErasure: OnErasure }[];
};

export const PERSONAL_TABLES = {
  // The supporter, and what the database deletes with their row.
  supporters: {
    holds: "That there is such a person, and when they were first seen",
    found: { by: "hand", how: "Its id is the supporter's" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  supporter_links: {
    holds: "Which records are theirs, and the email address or number each was linked by",
    found: { by: "cascade", from: "supporters", column: "supporter_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  supporter_merges: {
    holds: "Which supporters were merged into them, by ID",
    found: { by: "cascade", from: "supporters", column: "into_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  notes: {
    holds: "What staff wrote about them, who wrote it and when",
    found: { by: "cascade", from: "supporters", column: "supporter_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },

  // The forms they filled in, and what hangs from each entry.
  form_entries: {
    holds:
      "Each form they filled in: their name, email address, number, town, the city they picked from the list of the world's cities, postcode and the first line of their address, and whether they ticked the box to hear from us",
    found: { by: "hand", how: "Its id is the form_entry_id of one of their links (supporter_links)" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  form_entry_luma: {
    holds: "Whether Luma took them for each event a form registered them on",
    found: { by: "cascade", from: "form_entries", column: "entry_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  signup_upload_entries: {
    holds: "Which import of sign-ups their entry came from",
    found: { by: "cascade", from: "form_entries", column: "entry_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  conference_signups: {
    holds:
      "Their conference sign-up: their answers about themselves, access needs, bed and nights, emergency contact, and staff's note",
    found: { by: "cascade", from: "form_entries", column: "entry_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  open_letter_signatures: {
    holds: "Their signature on an open letter: their college, what they are there, and whether their name is shown",
    found: { by: "cascade", from: "form_entries", column: "entry_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  open_letter_requests: {
    holds: "An open letter's form they filled in, whose emailed link they haven't used: all they gave on it",
    found: { by: "address", email: "email", number: null },
    onErasure: { rows: "deleted" },
    except: [],
  },

  // Their letters to MPs.
  letters: {
    holds: "Each letter they wrote to their MP: who to, its status and when",
    found: { by: "hand", how: "The letters of their form entries (letters_from_supporters.entry_id)" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  letters_from_supporters: {
    holds: "Each letter as sent, its subject, and the draft it started from",
    found: { by: "cascade", from: "letters", column: "id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  letter_events: {
    holds: "What happened to each letter of theirs: queued, sent, bounced, relayed",
    found: { by: "cascade", from: "letters", column: "letter_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  letter_replies: {
    holds: "Every message the MP's office and they sent each other, whose words are in Netlify Blobs",
    found: { by: "cascade", from: "letters", column: "letter_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  letter_relays: {
    holds: "Each message relayed between them and the MP's office, and whether it went",
    found: { by: "cascade", from: "letters", column: "letter_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  proxies: {
    holds:
      "Their proxy, the address on the letters inbox their letters go from, named from their name and keyed by their email address",
    found: { by: "hand", how: "The proxies of their letters (letters_from_supporters.proxy_id)" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  sends: {
    holds:
      "The log of sent emails and texts: each to an address or number of theirs, and each of their letters' emails, with its From address",
    found: {
      by: "hand",
      how: "The sends of their letters, by letter; the sends of the copies they were sent; and what we sent them ourselves, to an address or number of theirs (erasedByAddress in lib/email/purposes.ts)",
    },
    onErasure: { rows: "deleted" },
    except: [
      {
        which: "A letter's own send to the MP, kept as a record that a letter went to that MP",
        onErasure: { rows: "blanked", columns: ["from_address"] },
      },
      {
        which:
          "Each send of a copy of a broadcast they were sent, kept, as what became of it is, so the broadcast's counts stay true",
        onErasure: { rows: "blanked", columns: ["address"] },
      },
    ],
  },
  email_sends: {
    holds: "What an email in the log of sends has besides: its subject, which can be words of theirs",
    found: { by: "hand", how: "The rows of their sends (sends.id)" },
    onErasure: { rows: "deleted" },
    except: [
      {
        which: "A letter's own send to the MP, and each send of a copy of a broadcast they were sent, whose sends stay",
        onErasure: { rows: "blanked", columns: ["subject"] },
      },
    ],
  },
  send_events: {
    holds:
      "What a provider said of each email or text sent them: delivered, read, failed or bounced, and for a failure or a bounce its own words, which can quote their address",
    found: { by: "hand", how: "The events of the sends of the copies they were sent" },
    // What happened and when stays with the copy's send, so the broadcast's counts stay true.
    onErasure: {
      rows: "rewritten",
      how: "Everything in its details that is words goes; a number or a flag there stays, such as that a send never finished",
    },
    except: [
      {
        which: "What became of the sends that are deleted, which go with them, by the database's cascade",
        onErasure: { rows: "deleted" },
      },
    ],
  },

  // What Luma and CiviCRM gave us of them.
  luma_people: {
    holds: "Their Luma account: their name and email address, and when they followed our calendar",
    found: { by: "hand", how: "Its user_id is the luma_user_id of one of their links (supporter_links)" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  luma_guests: {
    holds: "Each event they registered for, with their number, postcode and the first line of their address",
    found: { by: "cascade", from: "luma_people", column: "user_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  luma_event_hosts: {
    holds: "Which of our events they host",
    found: { by: "cascade", from: "luma_people", column: "user_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  luma_events: {
    holds:
      "Where each of our events is, as Luma gives it, which for one whose location Luma shows only to those registered may be a host's home",
    found: { by: "nothing" },
    onErasure: { rows: "not reached", why: "The place is the event's on Luma, and the next import copies it again" },
    except: [],
  },
  luma_erased: {
    holds: "The Luma ID of each account of someone erased",
    found: { by: "nothing" },
    onErasure: { rows: "kept", why: "So that the Luma import never copies them back" },
    except: [],
  },
  civicrm_contacts: {
    holds:
      "Their record as a member: their name, email address, town, postcode and number, when they joined and what they wanted to do, and their lists and flags",
    found: {
      by: "hand",
      how: "Its contact_id is the civicrm_contact_id of one of their links (supporter_links), or its email is one of theirs",
    },
    onErasure: { rows: "deleted" },
    except: [],
  },
  civicrm_erased: {
    holds: "The CiviCRM contact ID of each record of someone erased",
    found: { by: "nothing" },
    onErasure: { rows: "kept", why: "So that the CiviCRM import never copies them back" },
    except: [],
  },
  civicrm_updates: {
    holds:
      "What we sent CiviCRM for them: each opt-out, and each yes ticked on the contact preferences page, with the address or number",
    found: {
      by: "hand",
      how: "Its email or phone is one of theirs, once CiviCRM has answered; a yes goes with its row of preference_choices, by the database's cascade",
    },
    onErasure: { rows: "deleted" },
    except: [
      {
        which: "An opt-out CiviCRM hasn't answered yet",
        onErasure: { rows: "kept", why: "It's an opt-out, which goes to CiviCRM still" },
      },
    ],
  },
  whatsapp_erased: {
    holds: "A hash of each number of someone erased",
    found: { by: "nothing" },
    onErasure: { rows: "kept", why: "So that a WhatsApp group's next upload doesn't add them again" },
    except: [],
  },
  email_erased: {
    holds: "A hash of each email of someone erased",
    found: { by: "nothing" },
    onErasure: { rows: "kept", why: "So that a later bulk upload doesn't add them again" },
    except: [],
  },

  // What's kept under an address or a number of theirs.
  opt_outs: {
    holds: "Each thing an address or number of theirs stopped, where the stop came from and when",
    found: { by: "address", email: "address", number: "address" },
    onErasure: { rows: "kept", why: "It exists to honour their wish not to be contacted" },
    except: [],
  },
  email_problems: {
    holds: "That an email to an address of theirs bounced or was reported as spam, and the provider's reason",
    found: { by: "address", email: "address", number: null },
    onErasure: { rows: "kept", why: "So that we don't send to the address again" },
    except: [],
  },
  email_blocks: {
    holds: "That an address of theirs is blocked",
    found: { by: "address", email: "address", number: null },
    onErasure: { rows: "kept", why: "So that we don't send to the address again" },
    except: [],
  },
  preference_links: {
    holds: "Each link to the contact preferences page for an address or number of theirs",
    found: { by: "address", email: "address", number: "address" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  preference_choices: {
    holds: "Each yes they ticked on the contact preferences page, with the words beside it",
    found: { by: "address", email: "address", number: "address" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  whatsapp_unreachable: {
    holds: "That a number of theirs isn't on WhatsApp",
    found: { by: "address", email: null, number: "number" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  waiting_room: {
    holds:
      "Their place in the WhatsApp waiting room: their number and WhatsApp name, where they came from, and what was decided",
    found: { by: "address", email: null, number: "number" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  waiting_room_messages: {
    holds: "Their chat in the WhatsApp waiting room, both ways",
    found: { by: "cascade", from: "waiting_room", column: "person_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  unmatched_mail: {
    holds: "The sender and subject of their mail to a shared mailbox that matched no politician",
    found: { by: "address", email: "sender", number: null },
    // The Gmail ID stays, so that the message is reported once, and no more.
    onErasure: { rows: "blanked", columns: ["sender", "subject"] },
    except: [],
  },

  // One-off emails.
  one_off_messages: {
    holds:
      "Each one-off email with their address on it or in what it quotes: its sender, recipients and subject, and the addresses and names it quotes, with its words in Netlify Blobs",
    found: { by: "hand", how: "An email address of theirs is on it, or in what it quotes (eraseOneOffs())" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  one_off_threads: {
    holds: "The subject of each thread of one-off emails, which may be words of theirs",
    found: { by: "hand", how: "The threads their messages' going leaves empty (eraseOneOffs())" },
    onErasure: { rows: "deleted" },
    except: [
      {
        which: "A thread that still has someone else's message",
        onErasure: {
          rows: "not reached",
          why: "It stays for the messages left, and nothing says whose its subject is",
        },
      },
    ],
  },
  one_off_erased: {
    holds: "The Gmail ID, and a hash of the Message-ID, of each message deleted for someone erased",
    found: { by: "nothing" },
    onErasure: { rows: "kept", why: "So that reading its thread again doesn't keep the message again" },
    except: [],
  },

  // Broadcasts.
  broadcast_messages: {
    holds:
      "Each copy of a broadcast they were sent: their address or number, and its merge values, which are their name and their MP's name and constituency",
    found: { by: "hand", how: "Its supporter_id is theirs" },
    // That one was sent stays, so the broadcast's counts stay true. A copy still to go is skipped too.
    onErasure: { rows: "blanked", columns: ["supporter_id", "address", "merge_values"] },
    except: [],
  },
  broadcast_message_events: {
    holds:
      "What they did about each copy they were sent: replied, or opted out, with how, which can quote their address",
    found: { by: "hand", how: "The events of the copies they were sent (broadcast_messages.supporter_id)" },
    // What happened and when stays with the copy, so the broadcast's counts stay true.
    onErasure: {
      rows: "rewritten",
      how: "Everything in its details that is words goes; a number or a flag there stays",
    },
    except: [],
  },
  broadcast_replies: {
    holds:
      "Each reply of theirs to a broadcast: their address or number, its subject and, for a text, its words; an email's words are in Netlify Blobs",
    found: {
      by: "hand",
      how: "The replies to the copies they were sent, and those from an address or number of theirs, as a merge of two supporters can take a copy from them",
    },
    onErasure: { rows: "deleted" },
    except: [],
  },
  broadcast_answers: {
    holds: "Our answers to their replies to broadcasts",
    found: { by: "cascade", from: "broadcast_replies", column: "reply_id" },
    onErasure: { rows: "deleted" },
    except: [],
  },
  mailings: {
    holds:
      "Who each broadcast is to, as the supporters list's filters, whose search or Near filter can hold their name, email address, number or postcode",
    found: {
      by: "hand",
      how: "Every broadcast that will take no more copies is read for their exact details: one that has all gone, one staff stopped, and one that stopped itself whose end has passed (eraseFromFinishedBroadcasts())",
    },
    onErasure: {
      rows: "rewritten",
      how: "Their names, email addresses, numbers and postcodes come out of its search and its Near filter, as out of a saved filter's",
    },
    except: [
      {
        which: "A draft, a broadcast scheduled or sending, and one that stopped itself and can be set going again",
        onErasure: {
          rows: "not reached",
          why: "Taking the search out of a broadcast that can still send would send it to everyone its other filters find",
        },
      },
    ],
  },

  // What staff keep and did.
  saved_filters: {
    holds:
      "A staff list's search and filters under a name: a search or Near filter, and the name it starts with, can hold their name, email address, number or postcode",
    found: { by: "hand", how: "Every saved filter is read for their exact details (eraseFromSavedFilters())" },
    onErasure: {
      rows: "rewritten",
      how: "Their names, email addresses, numbers and postcodes come out of its name and its typed parameters",
    },
    except: [],
  },
  audit_log: {
    holds:
      "What staff did to them, by their ID; and an opt-out staff recorded, or an address blocked or unblocked, by the address or number",
    found: { by: "nothing" },
    onErasure: {
      rows: "kept",
      why: "To show who did what, their erasure included; an entry goes after a month (lib/jobs/log-retention.server.ts)",
    },
    except: [],
  },
} as const satisfies Record<string, PersonalRows>;

/** A table that holds something of a supporter. */
export type PersonalTable = keyof typeof PERSONAL_TABLES;

/** Every such table, with what it holds and what erasure does. */
export const personalTables = (): [PersonalTable, PersonalRows][] =>
  Object.entries(PERSONAL_TABLES) as [PersonalTable, PersonalRows][];
