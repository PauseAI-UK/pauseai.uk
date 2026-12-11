// Numbers as people type them in the UK, each with the international form
// it is, or null where it can't be read as one, as phoneNumber() in
// lib/phone.ts reads them there; and with those, what the database's
// `phone` domain must keep or refuse as isInternational() does.
export const PHONE_NUMBERS: [typed: string, number: string | null][] = [
  ["+447700900123", "+447700900123"],
  ["+44 7700 900123", "+447700900123"],
  ["+44 (0)7700 900123", "+447700900123"],
  ["+4407700900123", "+447700900123"],
  ["07700 900123", "+447700900123"],
  ["07700-900-123", "+447700900123"],
  ["(07700) 900.123", "+447700900123"],
  ["020 7946 0000", "+442079460000"],
  ["0044 7700 900123", "+447700900123"],
  ["447700900123", "+447700900123"],
  ["+1 555 555 0100", "+15555550100"],
  ["+353 1 679 1234", "+35316791234"],
  ["  07700 900123  ", "+447700900123"],
  // A UK mobile with its 0 dropped, as a spreadsheet does.
  ["7700900123", "+447700900123"],
  // A UK freephone number, a digit shorter than most.
  ["0800 123456", "+44800123456"],
  // Italy's numbers keep their 0 after the country code.
  ["+39 06 6982 1234", "+390669821234"],
  // Another country's, without its +.
  ["15555550100", null],
  ["55 27 98871-5031", null],
  // A digit a paper form didn't show.
  ["0770?900123", null],
  ["07700 9001", null],
  // A local number without its area code, the length of the UK's few seven-digit numbers.
  ["946 0000", null],
  // A French mobile as dialled in France, the length of the UK's nine-digit numbers.
  ["06 12 34 56 78", null],
  ["612345678", null],
  ["+44 0770 09001", null],
  // An extension, which a text can't reach.
  ["020 7946 0000 ext 5", null],
  ["+", null],
  ["", null],
  ["  ", null],
  ["+0447700900123", null],
  ["+4477009001231234", null],
  ["call me", null],
];

/** The same, as people type them in the US, and as phoneNumber() reads them there. */
export const US_PHONE_NUMBERS: [typed: string, number: string | null][] = [
  ["415 555 0100", "+14155550100"],
  ["(415) 555-0100", "+14155550100"],
  ["415.555.0100", "+14155550100"],
  ["1 415 555 0100", "+14155550100"],
  ["+1 415 555 0100", "+14155550100"],
  ["+44 7700 900123", "+447700900123"],
  // Dialled from the US, another country's number starts 011.
  ["011 44 7700 900123", "+447700900123"],
  // Without its area code.
  ["555 0100", null],
  // A UK number, without its country code.
  ["07700 900123", null],
  ["", null],
];
