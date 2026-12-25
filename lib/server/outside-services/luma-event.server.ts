import "server-only";
import { z } from "zod";
import { lumaGet, type LumaPage } from "./luma-api.server";

// One of our events' hosts and the questions it asks those who register,
// from Luma's details of the event (GET /v1/events/get), for the import: the
// calendar's list of events has neither. Every event has at least one host,
// its creator. Luma gives both for events our calendar manages.

/** A host as the import keeps them: their Luma user ID, email and name, empty if Luma has none. */
export type EventHost = { userId: string; email: string; name: string };

/** An event's hosts, as a page of one, and its questions' labels, in Luma's order. */
export type EventHostsAndQuestions = LumaPage<EventHost> & { questions: string[] };

/** An event our calendar manages, as far as the import reads its details. */
const EVENT = z.object({
  hosts: z.array(
    z.object({
      id: z.string(),
      /** None for an event another calendar runs, whose hosts' addresses Luma keeps from us. */
      email: z.string().nullish(),
      name: z.string().nullable(),
    }),
  ),
  /** None where the event asks nothing, or another calendar runs it. */
  registration_questions: z.array(z.object({ label: z.string() })).nullish(),
});

/**
 * An event's hosts and questions, the hosts as a page of one, for the
 * import's budget, which counts the request and notes Luma's rate limit. A
 * host without an email is skipped, and so is a question with a blank
 * label. Throws as lumaGet does.
 */
export async function getEventHostsAndQuestions(eventId: string): Promise<EventHostsAndQuestions> {
  const { data, remaining } = await lumaGet("/v1/events/get", EVENT, new URLSearchParams({ event_id: eventId }));
  return {
    entries: data.hosts.flatMap((host) =>
      host.email ? [{ userId: host.id, email: host.email, name: host.name ?? "" }] : [],
    ),
    questions: (data.registration_questions ?? []).flatMap((question) =>
      question.label.trim() ? [question.label.trim()] : [],
    ),
    remaining,
  };
}
