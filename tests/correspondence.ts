import { sql } from "./build";
import { addRow, addRows } from "./database";

// A politician's messages, straight into the tables: the replies kept on a
// letter's thread, and one-off threads and their messages.

/** Adds a message kept on a letter's thread, by its Gmail ID: from the politician's side unless `us` or `supporter`. */
export async function addTestReply(
  letterId: number,
  id: string,
  fields: { from: string; name?: string; us?: boolean; supporter?: boolean },
): Promise<void> {
  await addRow("letter_replies", {
    letter_id: letterId,
    account: "policy@pauseai.uk",
    gmail_message_id: id,
    gmail_thread_id: "t",
    from_address: fields.from,
    from_name: fields.name ?? "",
    at: "2026-10-01T09:00:00Z",
    from_us: fields.us ?? false,
    from_supporter: fields.supporter ?? false,
    blob_key: id,
    size: 1,
  });
}

/** Adds a one-off thread with these politicians on it, and returns its ID. */
export async function addTestThread(politicians: number[], subject: string, someoneElse: boolean): Promise<number> {
  const { id } = await addRow("one_off_threads", { subject, someone_else: someoneElse, latest_at: sql("now()") });
  await addRows(
    "one_off_thread_people",
    ...politicians.map((person) => ({ thread_id: id, notable_person_id: person })),
  );
  return id;
}

/** Adds a message to a one-off thread, by its Gmail ID. */
export async function addTestMessage(
  thread: number,
  id: string,
  from: string,
  fields: { name?: string; us?: boolean; subject?: string; at?: string } = {},
): Promise<void> {
  await addRow("one_off_messages", {
    thread_id: thread,
    account: "policy@pauseai.uk",
    gmail_message_id: id,
    gmail_thread_id: "t",
    from_address: from,
    from_name: fields.name ?? "",
    addresses: [from],
    subject: fields.subject ?? "A thread",
    at: fields.at ?? "2026-10-02T09:00:00Z",
    from_us: fields.us ?? false,
    blob_key: id,
    size: 1,
  });
}
