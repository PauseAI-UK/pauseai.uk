// Luma's events and guests with every field Luma's API gives one
// (https://public-api.luma.com/openapi.json), as far as the site reads them,
// from the few a fixture or a test says, for the fake Luma and for tests.

/** An event as Luma's calendar lists it: a public one of ours, online, taking anyone, but for what `event` says. */
export function wholeLumaEvent(event: { geo_address_json?: object | null; [field: string]: unknown }) {
  const place = event.geo_address_json;
  return {
    id: "evt-example",
    url: "example",
    name: "Example",
    start_at: "2030-01-01T12:00:00.000Z",
    created_at: "2026-01-01T00:00:00.000Z",
    timezone: "Europe/London",
    platform: "luma",
    access: "manage",
    cover_url: "",
    location_type: place ? "offline" : "online",
    location_visibility: "public",
    visibility: "public",
    require_approval: false,
    coordinate: null,
    tags: [],
    ...event,
    geo_address_json: place
      ? { address: "", full_address: null, city: null, region: null, country: null, ...place }
      : null,
  };
}

/** A guest as Luma's API lists one, approved, but for what `guest` says. */
export function wholeLumaGuest(guest: Record<string, unknown>) {
  return {
    id: "gst-example",
    user_id: "usr-example",
    user_email: "guest@example.com",
    user_name: null,
    approval_status: "approved",
    registered_at: null,
    invited_at: null,
    phone_number: null,
    utm_source: null,
    registration_answers: null,
    ...guest,
  };
}
