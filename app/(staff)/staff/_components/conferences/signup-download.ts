import type { Organisation } from "@/lib/organisations";
import { eventSlot, nightWords } from "@/lib/conferences/conferences";
import type { ConferencePage } from "@/lib/conferences/records.server";
import type { SignupToDownload } from "@/lib/conferences/signups";
import type { Download } from "@/lib/server/staff-download.server";
import type { DownloadColumn } from "@/lib/staff-list";
import { eventsCopy } from "../events/copy";
import { conferencesCopy } from "./copy";
import { eventStatusWords } from "./SupporterSignups";

const copy = conferencesCopy.conference.signups;

/**
 * The download of a conference's sign-ups, every one: a spreadsheet for
 * booking beds, so one row a person, with who they are and how to reach
 * them; where they stand for each event; their bed and a column for each
 * night it offers, Yes for those they chose; a column for each question
 * their forms asked that anyone answered, in the order they were first
 * asked; and when they signed up. Named for the conference.
 */
export function signupsDownload(
  conference: ConferencePage,
  rows: SignupToDownload[],
  organisation: Organisation,
): Download<SignupToDownload> {
  const questions = [...new Set(rows.flatMap((row) => row.answers.map((answer) => answer.question)))];
  const columns: DownloadColumn<SignupToDownload>[] = [
    { key: "name", label: eventsCopy.event.columns.name, text: (row) => row.name },
    { key: "email", label: copy.email, text: (row) => row.email },
    { key: "phone", label: copy.phone, text: (row) => row.phone },
    ...conference.events.map((event) => ({
      key: event.id,
      label: `${eventSlot(event.startAt, organisation)} ${event.name}`,
      text: (row: SignupToDownload) => (row.events[event.id] ? eventStatusWords(row.events[event.id]) : null),
    })),
    { key: "bed", label: copy.bed, text: (row) => row.bed && copy.beds[row.bed] },
    ...conference.nights.map((night) => ({
      key: night,
      label: nightWords(night, organisation),
      text: (row: SignupToDownload) => (row.nights?.includes(night) ? copy.chosen : null),
    })),
    ...questions.map((question, i) => ({
      key: `answer${i + 1}`,
      label: question,
      text: (row: SignupToDownload) => row.answers.find((answer) => answer.question === question)?.answer ?? null,
    })),
    { key: "at", label: copy.at, text: (row) => row.at, day: true },
  ];
  return { what: conference.name, filters: [], columns, rows };
}
