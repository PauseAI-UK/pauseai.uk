import "server-only";
import { lumaGet, type LumaPage } from "./luma-api.server";

// One of our events' hosts and the questions it asks those who register,
// from Luma's details of the event (GET /v1/events/get), for the import: the
// calendar's list of events has neither. Every event has at least one host,
// its creator. Luma gives both for events our calendar manages.

/** A host as the import keeps them: their Luma user ID, email and name, empty if Luma has none. */
export type EventHost = { userId: string; email: string; name: string };

/** An event's hosts, as a page of one, and its questions' labels, in Luma's order. */
export type EventHostsAndQuestions = LumaPage<EventHost> & { questions: string[] };

type ApiHost = { id?: string; email?: string | null; name?: string | null } | null;
type ApiQuestion = { label?: unknown } | null;

/**
 * An event's hosts and questions, the hosts as a page of one, for the
 * import's budget, which counts the request and notes Luma's rate limit. A
 * host without an ID or an email is skipped, and so is a question without a
 * label. Throws as lumaGet does.
 */
export async function getEventHostsAndQuestions(eventId: string): Promise<EventHostsAndQuestions> {
  const { data, remaining } = await lumaGet<{ hosts?: ApiHost[]; registration_questions?: ApiQuestion[] | null }>(
    "/v1/events/get",
    new URLSearchParams({ event_id: eventId }),
  );
  return {
    entries: (data.hosts ?? []).flatMap((host) =>
      host?.id && host.email ? [{ userId: host.id, email: host.email, name: host.name ?? "" }] : [],
    ),
    questions: (data.registration_questions ?? []).flatMap((question) =>
      typeof question?.label === "string" && question.label.trim() ? [question.label.trim()] : [],
    ),
    remaining,
  };
}
