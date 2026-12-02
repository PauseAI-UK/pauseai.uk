// Links to our events on Luma's own pages, for staff logged in to it.

/** Where event `id` is changed on Luma: its tags, place and who can see it among the rest. */
export function lumaEditHref(id: string): string {
  return `https://luma.com/event/manage/${encodeURIComponent(id)}`;
}
