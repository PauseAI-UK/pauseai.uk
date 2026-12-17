# When an outside service fails for a while

## The problem

The scheduled jobs import from outside services, such as Luma, Gmail,
Wikidata and the parliaments' sites. Sometimes a service is slow or down for
a few minutes. Today staff get an email the first time a job's run goes
wrong, even if the next run works.

Last night staff got six emails. None of them needed anyone to do anything.

| Job                        | When (UK time)             | What happened                                    |
| -------------------------- | -------------------------- | ------------------------------------------------ |
| Luma import                | 00:22, 00:32, 00:42, 00:52 | Luma took more than 20 seconds to list guests    |
| Scottish Parliament import | 06:22                      | Wikidata took more than 20 seconds               |
| NI Assembly import         | 06:24                      | The Assembly's site took more than 20 seconds    |

Each Luma run that went wrong was followed by one that worked, so each
counted as new and sent its own email.

Over the last month, 11 of the 18 emails about jobs were like these. The
service was slow, wouldn't connect, answered with its own error (500 or
502), or said we'd asked too much. The rest needed someone to look.

## What staff will notice

| When                                          | Today                         | After                                                  |
| --------------------------------------------- | ----------------------------- | ------------------------------------------------------ |
| A service fails once and then works           | Often an email                | Nothing. The site tried again and it worked            |
| A service is down for a few minutes           | An email for each bad run     | The job's page shows it. No email                      |
| A service stays down                          | One email                     | One email, once the site has tried for a few minutes   |
| Our key is refused, or something has gone     | An email straight away        | The same                                               |
| A bug in our code                             | An email straight away        | The same                                               |
| The health check                              | Bad after three bad runs      | The same                                               |

## Which failures fix themselves

Each failure from an outside service already says what kind it is. These
kinds usually fix themselves, so the site tries again:

- no answer within 20 seconds
- couldn't connect
- too many requests (429, or Gmail's limit a minute)
- the service's own error (500, 502, 503 or 504)

These need someone, so staff are emailed straight away, as now:

- our key is missing or refused (401 or 403)
- what we asked for isn't there (404)
- any other refusal, such as 400
- an error in our own code

## How the site tries again

It tries again in two places.

The first is inside the request. After a quick failure, such as a 500, it
waits 1 second and asks again, then 2, 4 and 8. Each wait is a little
random, and if the service says how long to wait, it waits that long. This
only happens for requests that are safe to repeat, such as reading a list.
Something like registering a person on Luma isn't repeated unless its code
says it's safe. Four services already do this, but only after a 429 or 503.

A job's request is cut off at 30 seconds, so the waits in the request can't
add up to more than about 15. A service that doesn't answer at all uses 20
seconds on one try, so there's no time left to try again inside the request.

The second is between runs. Every job is run by one background function,
which Netlify lets run for 15 minutes. If a run goes wrong only in the ways
listed above, that function waits and runs the job again: after about 30
seconds, then 1, 2 and 4 minutes. Each of these is a run of its own, on the
job's page.

Staff are emailed only if the last of these runs goes wrong too.

The health check goes bad when a job has gone wrong at three of its
scheduled times in a row. The runs that try again count as part of the
scheduled time they follow, so four quick tries don't turn it bad by
themselves. If a
scheduled run starts in the meantime, the waiting run stops and leaves it to
that one.

The code's comments say Netlify tries a failed background function again,
but it didn't for ours. The NI Assembly import failed on 26 November and 16
December, and neither was run again until someone pressed the button.

## How every service and job is made to do this

Nothing here is written for one service or one job. Both kinds of trying
again happen in shared code that every request and every run already goes
through. Where something has to be decided for each one, the types make a
new service or job decide it, or the code won't compile. No new lint rules
are needed. The one rule already there, that nothing calls `fetch()` itself,
keeps every request going through the shared code.

- **Each kind of failure says whether it fixes itself.** The kinds are listed
  in one table with a yes or no for each, so a new kind can't be added
  without saying. Today a 500 and a 400 are the same kind ("refused"), so a
  server's own error becomes a kind of its own, and the services that work
  out their own kinds (Gmail, Postmark, CiviCRM, WhatsApp) say which of
  theirs it is.
- **Each request that sends something says what happens if it's sent
  twice.** A GET is a read. A POST, PUT or DELETE has to say one of three
  things, or it won't compile:
  - it only reads, such as a Wikidata query or looking up postcodes;
  - doing it twice leaves the same result, such as adding a label in Gmail
    or moving a message to Trash;
  - it would happen twice, such as sending an email or a WhatsApp message.
    These are tried again only after "too many requests" (429), when we know
    the service did nothing. After no answer, or a 500, we can't know, so
    they're left to the sending's own trying later, as now.

  Turnstile's spam check looks like a read but isn't: each token can be
  checked once, so a second try would tell a real person they failed it. It
  goes in the last group.

  Adding a guest on Luma goes in the middle group. On 17 December we added
  the same made-up address to a past event twice, and Luma kept one guest,
  with the same ID and the same time of registering. That test had Luma's
  emails turned off, so it doesn't show whether a second add would email the
  guest again. Luma's docs don't say. A second confirmation email, now and
  then, is better than a registration that waits for the next run.

  The four services' own `retries` setting goes, as every request now does
  this.
- **Each job says whether to run it again after a failure that fixes
  itself.** This is a new required field in its entry in the list of jobs,
  next to its schedule. Most say yes. The press survey says no, as it takes
  12 minutes and asks Claude about each find, and it already tries a find it
  couldn't read again the next night, up to three times.
- **A problem keeps the kind of the failure that caused it**, so whether to
  email can be worked out for every job in one place. A job reporting a
  problem already passes in the error that caused it, and the shared code
  reads the kind from that.
- **The time a request has left** is set once by whatever started it: the
  job's run, or a person waiting on a page. A page gets one quick retry at
  most.

## Applied to last night

The Luma import would have tried again 30 seconds after each slow run. The
next scheduled run worked each time, so the retry most likely would have too. The Scottish Parliament and NI Assembly imports would
have tried again within a few minutes. Nobody would have been emailed
unless those tries failed as well.
