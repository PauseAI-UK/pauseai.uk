# Links to the march sign-up

The next march's sign-up is at pauseai.uk/demonstrations/march-against-ai-extinction-apr-27. The short link
pauseai.uk/march redirects there and keeps the tags, so it's the one to give out. pauseai.uk/march-against-ai-extinction
does the same. Both go to whichever march is next (`MARCH_PATH` in `lib/content/pauseai-uk/redirect-addresses.ts`), so a link
given out for one march leads to the one after it once it's over. A past march keeps its own page, without the form.

Every tracked link to the sign-up has one tag and nothing else, utm_source,
a short code saying where the link came from. Google Analytics (GA) counts
visits and registrations by that code, and this page is the key to the
codes. GA reads the code from the page's address. The sign-up keeps it too,
on the person's form entry (`form_entries.utm_source`), and doesn't pass it
to Luma.

| utm_source | Whose links                                    |
| ---------- | ---------------------------------------------- |
| `sh`       | Shares from the share card, every app the same |
| `in`       | Influencer outreach                            |
| The rest   | PauseAI UK's own channels, below               |

The share link is `shareUrl` in `lib/content/pauseai-uk/march-signup.ts`. The link doesn't say
which app a share went to. The `march_share` event's `share_method` does (below).

## Our own channels

Use the link for the place the post goes. A new place gets a new two-letter
code that isn't taken already, and is listed here.

| Where                                | utm_source | Link                                     |
| ------------------------------------ | ---------- | ---------------------------------------- |
| Newsletter                           | `nl`       | `https://pauseai.uk/march?utm_source=nl` |
| Email to local groups and volunteers | `ve`       | `https://pauseai.uk/march?utm_source=ve` |
| Email signatures                     | `es`       | `https://pauseai.uk/march?utm_source=es` |
| Instagram bio                        | `ib`       | `https://pauseai.uk/march?utm_source=ib` |
| Instagram story link sticker         | `is`       | `https://pauseai.uk/march?utm_source=is` |
| TikTok bio                           | `tt`       | `https://pauseai.uk/march?utm_source=tt` |
| X                                    | `tw`       | `https://pauseai.uk/march?utm_source=tw` |
| Bluesky                              | `bs`       | `https://pauseai.uk/march?utm_source=bs` |
| Facebook page                        | `fb`       | `https://pauseai.uk/march?utm_source=fb` |
| Threads                              | `th`       | `https://pauseai.uk/march?utm_source=th` |
| LinkedIn page                        | `li`       | `https://pauseai.uk/march?utm_source=li` |
| YouTube descriptions                 | `yt`       | `https://pauseai.uk/march?utm_source=yt` |
| WhatsApp and Signal community groups | `wa`       | `https://pauseai.uk/march?utm_source=wa` |
| Discord                              | `dc`       | `https://pauseai.uk/march?utm_source=dc` |
| Posters (the QR code)                | `po`       | `https://pauseai.uk/march?utm_source=po` |
| Flyers (the QR code)                 | `fl`       | `https://pauseai.uk/march?utm_source=fl` |
| The Luma event page                  | `lu`       | `https://pauseai.uk/march?utm_source=lu` |

Where the link has to be typed, as when it's printed on a poster or said
aloud, the tag is lost. So:

- put the QR code on print;
- say "link in bio" in a caption;
- print plain pauseai.uk/march as the words.

Links from pauseai.uk's own pages to the sign-up have no tag, as GA would
start a new visit at them.

## Influencer outreach

Give influencers `https://pauseai.uk/march?utm_source=in`, one link for all
of them. Where it's said aloud or typed from a caption rather than clicked,
the tag is lost, and the visit counts as untagged.

## The sign-up's events

The sign-up sends two events straight to Google Analytics through gtag
(`app/(sites)/_components/analytics.client.ts`).
GA gets page views the same way, set up by `gtag("config", "G-DLLRWZCYD7")`
in `components/layout/CookieConsent.tsx`. The events:

| Event          | When                                                                                           | Data                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `march_signup` | Someone registered, once Luma took them                                                        | None                                                                                                                                  |
| `march_share`  | Someone shared, by pressing an app, copying the message, or sharing from a phone's share sheet | `share_method`: `whatsapp`, `telegram`, `x`, `bluesky`, `facebook`, `threads`, `linkedin`, `reddit`, `email`, `copy` or `share_sheet` |

They don't go through Google Tag Manager (container GTM-K7P36Q7F), so
nothing in GTM needs setting up. Don't add a GA4 event tag for them there,
as GA would count each one twice.

They're sent only where GA is loaded, which is on the live site, for
someone who hasn't declined analytics.

In GA:

- under Admin, Events, mark `march_signup` as a key event;
- under Admin, Custom definitions, add an event-scoped custom dimension for
  `share_method`.

## Seeing it in Google Analytics

With only a source on a link, GA puts its visits in the Unassigned channel,
so look by Session source.

- Registrations by where they came from: Explore, a free-form exploration,
  the event count of `march_signup` by Session source, read with the
  tables above.
- Visits: Reports, Acquisition, Traffic acquisition, by Session source.
- Shares by app: Reports, Engagement, Events, `march_share`, by the
  `share_method` dimension.
