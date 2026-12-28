# Writing to a member of the Bundestag

Email your MP lets someone in the UK find their MP by postcode, then edit and send a letter, with the replies passed back to them. This plan does the same for Germany's parliament, the Bundestag. Germany is one of the first countries we'd like to offer this to, and the work is ordered so that the next country is mostly data.

Everything here waits for the questions at the end. **No real letter is sent until the data protection questions are settled** ("Whose it is", below).

## Why the site sends the letters

PauseAI Deutschland has [a tool](https://www.pause-ai.de/mailtool) that opens a letter in the supporter's own email app, so the chapter can't see what was sent or answered. Sent by this site, a letter goes at one press, the member's office never sees the supporter's own address, and staff see each letter and reply. In return the site holds each supporter's name, address, letter and replies.

## What a German supporter sees

A **Wahlkreis** is a constituency for the Bundestag. There are 299, and 630 members. A Wahlkreis elects at most one member, its **direct member**. The other members come from their party's **list** for one of the 16 Länder, Germany's states. Most of those also stood in a Wahlkreis, and lost.

1. The page is in German. It asks for a name, the first line of an address and a postcode, as the UK's does.
2. If the postcode reaches into several Wahlkreise, the page names them and asks which is theirs.
3. The page shows the members for that Wahlkreis, the direct member first, each with their party and whether the Wahlkreis or a list elected them. The person picks one. In the UK there's only ever one, so this step isn't shown. If the organisation's form doesn't offer every member there, the page says so ("Which members are offered", below).
4. They edit the letter, preview it and send it, as in the UK. If the proposal below is agreed, they first tick a box agreeing to their political opinion being kept and passed on ("Whose it is", below).
5. The member's reply comes to them by email, and their answer goes back the same way.

The form is on a page of this site, and can also be shown inside a page of the chapter's own.

For example, Erika, in 50679 Köln, is asked which of the city's four Wahlkreise is hers. She picks Köln I, and is offered its direct member and the list members who stood there. She writes to one of them.

As now, each person can send one letter for each campaign.

## How a postcode finds a Wahlkreis

No official list says which Wahlkreis a postcode is in. The Federal Returning Officer's list says which Wahlkreis each municipality is in, and OpenPLZ's list of streets, made from OpenStreetMap, says which municipalities each postcode is in. `scripts/german-postcodes.mjs` joins the two:

| Postcodes                                         | How many |
| ------------------------------------------------- | -------- |
| In one Wahlkreis                                  | 7,217    |
| On a boundary, in two or three                    | 126      |
| In one of the 18 cities with several Wahlkreise   | 816      |

A postcode in one of those 18 cities is given all the city's Wahlkreise, as neither list says which part of the city it's in. That's a fair question in Köln, with four, but not in Berlin, with twelve. So before release the cities' postcodes are narrowed, by laying the official map of the Wahlkreise over a map of postcodes. What still reaches into several is asked.

The lookup is a file in the code, so a German postcode is sent to no outside service.

**Wahlkreise with no direct member.** Since 2025 a Wahlkreis's winner gets a seat only if their party's share of the vote covers it, and a direct member who leaves is replaced from the list. So 27 have no direct member now. In 23 of them, list members stood there. In the other four (Celle – Uelzen, Krefeld I – Neuss II, Darmstadt and Stuttgart II), no sitting member stood there, so the Land's are offered instead.

**Which members are offered.** Each organisation can set which parties' members its form offers, as a line of data in its entry. PauseAI UK's offers every party's. Where that leaves no one who stood in a Wahlkreis, its Land's other members are offered, as in the four above. The page then says that not every member is listed, and the server refuses a letter to one who isn't offered. An import still keeps every member, so staff see the whole Bundestag. A Land can have over 100 members, so its list has a search box.

**Members with no Wahlkreis.** 21 list members stood in none. They're offered only where a Land's are. The source doesn't give the Land of 18 of them, so staff set it.

## How the Bundestag is held

The Bundestag is one more body with one house, as the Senedd is: an entry in `lib/politician-houses.ts`, a class beside `lib/politicians/senedd.ts`, and a nightly import. A member is a row of `notable_people` and one of `politicians`, as an MP is.

### Table changes

No new tables. All of these go in one migration:

- **`letters_from_supporters.opinion_consent`** is a new column, if the proposal in "Whose it is" is agreed: which wording of the consent the supporter ticked, or empty for an organisation that doesn't ask for one.
- **`organisations`**: a row for the new organisation.
- **`politicians.house`** allows `bundestag`, and the index the MP lookup uses covers it.
- **`politicians.country`**, which holds a UK nation, allows a Land too, by its two letters. "Country" is then the wrong name. Supporters' places call the same thing `region`, so I'd rename it.
- **`politicians.elected_by`** is a new column: `constituency`, `list`, or empty where the body doesn't say. The page needs it to say who is the direct member. The Scottish Parliament and the Senedd could fill it in later.

One row of `politicians` is still one politician. With made-up people:

| Name           | House     | Constituency | Country | Elected by   | Party |
| -------------- | --------- | ------------ | ------- | ------------ | ----- |
| Erika Beispiel | bundestag | Köln I       | NW      | constituency | A party |
| Max Muster     | bundestag | Köln I       | NW      | list         | A party |
| Lena Liste     | bundestag |              | BY      | list         | A party |

IDs stay whole numbers, as the source's are. The parliaments stay in the code rather than in a table, as each has code of its own and the types then say what a new one lacks.

### What isn't stored

- The Wahlkreise, and which postcodes are in each. They're files in the code, as the UK's constituencies are.
- Which Wahlkreis someone said was theirs. The letter says who it went to.
- "Their member" for a German supporter, as there may be several. So broadcasts to German supporters can't name one.
- A member's gender, which is read only to choose Herr or Frau, as for Mr and Ms.

### What changes in the code first

Each of these has one member today, so it gets a contract, with the UK moved behind it, before Germany is added (`docs/code-rules.md`, "Kinds of a thing"). The UK's pages stay the same.

- **Who represents a postcode.** `findMp()` gives one MP. The contract gives a list of constituencies, each with its members. The form then sends the member picked, and the server checks they're one the postcode finds, so it still never takes an address from the form.
- **The form's words and place.** The campaign pages and their copy are in PauseAI UK's folders. The components move to `app/(sites)/_components/`, and take their words from the organisation.
- **The language.** `app/layout.tsx` says every page is English. The site's language becomes a setting. The staff pages stay in English.
- **The letters inbox.** `LETTERS_INBOX` is one setting for the whole site. Each organisation needs its own ("Sending the letters", below).
- **The form's API**, which only PauseAI UK's address answers (`servesApi()`).
- **The words "MP" and "(via PauseAI)"** in emails and on the staff pages.

"Dear" has to agree with gender in German ("Sehr geehrte Frau", "Sehr geehrter Herr"). A letter that opens "Guten Tag" followed by the salutation, "Frau Dr. Beispiel", avoids that and needs no code. A German speaker should say whether that's formal enough.

## Where the data comes from

| Source | Used for | Licence |
| --- | --- | --- |
| [abgeordnetenwatch.de's API](https://www.abgeordnetenwatch.de/api) | Members, parties, Wahlkreise, titles | CC0 1.0: no conditions. At most 30 requests a minute; an import makes two |
| [The Federal Returning Officer](https://www.bundeswahlleiterin.de/bundestagswahlen/2025/wahlkreiseinteilung/downloads.html) | Wahlkreise, and each municipality's | Datenlizenz Deutschland, Namensnennung 2.0: credit on the page |
| [OpenPLZ](https://github.com/openpotato/openplzapi.data), from OpenStreetMap | Which municipalities a postcode is in | Open Database License: credit, and a list made from it is shared under the same licence |
| [The Bundestag's own list](https://www.bundestag.de/xml/v2/mdb/index.xml) | Not used | Its [terms](https://www.bundestag.de/impressum) allow only private use without written consent |

The Bundestag's own list would be the better source, as every other body's import reads the body's own, and it gives every member's Land. It's worth asking for consent.

**Email addresses** are the weak point. None of these sources gives them. Members' addresses follow a pattern, `first.last@bundestag.de`, but I found no official page that says so. Made for today's members, it gives 466 of the 485 addresses on the list PauseAI Deutschland's tool uses. So the import would make the address by the pattern (`bundestagAddress()`), with a short list of exceptions that someone has checked. An address that bounces is blocked, and staff are told, as now.

## Whose it is

**Which organisation.** A new entry in `lib/organisations.ts`, for Germany. An entry has one country, one address, one language and one set of staff, so each further country is an entry too. One entry for all of Global's countries would need every one of those to become a list.

**The data controller** is the body that decides why and how the data is used, and answers for it. The proposed controller is Stichting PauseAI, and this waits for its agreement. The paperwork is handled outside this repo.

### A proposal, waiting for agreement

- **The condition** for holding someone's political opinion would be their explicit consent, Article 9(2)(a), where PauseAI UK relies on Article 9(2)(d).
- **Letters would be deleted** after a set time, such as 12 months after the last message about one.
- **The chapter's staff** would see letters on the controller's behalf.

### What the proposal changes

- **Asking.** The preview has a box of its own, not ticked in advance, and the letter can't be sent without it. It says who keeps the letter, that it goes to the member with the supporter's name and address, who can read it and the replies, and for how long. It's apart from the box about hearing from us, which stays optional.
- **Recording it.** The letter's row says which wording was agreed to (`opinion_consent`). When is the time the form was sent. Each wording is kept in the code under a name that's never reused.
- **Withdrawing it** has to be as easy as giving it. The supporter's copy of the letter has a link to a page with one button. Pressing it does what erasing a supporter does now: it deletes the letter, its replies and the supporter's details, and moves the messages in the letters inbox to Trash. In the first release the German organisation holds nothing else about them. Once it does, withdrawing has to delete the letters alone.
- **What withdrawing can't do.** A letter still waiting isn't sent, but one the member has can't be called back, and the page says so. A reply that comes later can't be passed on, so staff are told, as they are now for an erased supporter's.
- **Deleting on time.** The nightly tidying deletes letters older than the organisation's set time, in the same way. PauseAI UK has no set time, so nothing of its is deleted. What's left is a line in the send log that a letter went to that member, with no name or subject, so the campaign's count can still be made. Backups keep a letter for up to 90 days more, which the privacy policy has to say.
- **In the code**, the condition is a setting of each organisation, with two kinds, membership and consent. PauseAI UK's form doesn't change.

If the controller is another body, only its name in the words changes. If consent isn't the condition, the box, its column and the withdrawal page go.

## Addresses

Each country has a subdomain of `citizen-outreach.pauseai.info`, such as `de.citizen-outreach.pauseai.info`, for chapters whose own sites can't do this. A short address, `citizen-outreach.pauseai.info/de`, redirects to it, so there's one address to give out.

An address belongs to one organisation, so this needs no change to how the site finds whose a request is. Pages, staff pages, logins, cookies and headers are each country's own. The redirect, and a page at the top listing the countries, are the only new code. For each new country, someone adds a DNS record, the address in Netlify, and two return addresses in Google's settings. Turnstile, the check for bots, accepts every subdomain of an address it lists.

The other way was a path for each country at the one address. Then the organisation comes from the path, which changes code that every request to pauseai.uk goes through. And the staff pages' links start `/staff`, written out in about 125 files, so each country's staff pages would need a subdomain anyway.

## Sending the letters

A supporter's letter goes from a Gmail account used for nothing else, the **letters inbox**, with the supporter's name in its address: `letters+erika.beispiel@…`. Replies come back to it. Each country needs its own.

**In the code**, each organisation's letters inbox becomes a setting on its Keys page, where its other services' keys are, with PauseAI UK's still read from `LETTERS_INBOX`. That needs no migration. The account has to be at the organisation's own email domain (`isOwnAddress()`), so that domain is its letters domain.

**Which domain.** Offices that mark letters as spam hurt the domain they came from. So letters never go from `pauseai.info` or a subdomain of it, as mail services can judge a subdomain with its parent.

- A chapter with a domain of its own uses a subdomain kept for letters, such as `letters.pause-ai.de`. If that's judged badly, it may still touch the chapter's own mail, so a chapter that relies on its mail may prefer the next choice.
- A chapter without one uses a subdomain of one new domain that Global registers for letters alone, such as `de.` and `se.` of it. The countries share some of its reputation, but Global's mail doesn't.

A new domain has no reputation, so its first weeks should be tens of letters a day, not hundreds.

**What each country sets up**, once:

1. The letters domain, added to Global's Google Workspace as a secondary domain. The site's Google login and Gmail access are open only to accounts in that Workspace, and opening them to others would need Google's yearly security assessment. If a chapter's own mail is in another Workspace, check first that its subdomain can be added to Global's.
2. DNS records there: Google's MX, SPF, DKIM and DMARC, starting with DMARC's `p=none` and its reports.
3. One Gmail account for the letters, connected by logging in to the staff pages as it.
4. The same domain in Postmark, with its two DNS records, for the site's other emails, such as its notices to staff.

**How many.** Gmail sends at most 2,000 messages a day from one account, and the site stops at 1,950. Each letter is two messages, the letter and the supporter's copy, and each relayed reply is one more. So one country can send a little under 1,000 letters a day. The rest wait for the next day, as they do for PauseAI UK. A new Workspace account's limit can be lower at first.

## Showing the form in a chapter's page

A chapter can link to the form, or show it in an iframe, a page shown inside another. The iframe is small enough for the first release:

- **Which sites may show it.** Every page now sends `X-Frame-Options: DENY`. The form's pages instead send an enforced `frame-ancestors` header with the sites listed in the organisation's entry, so each country has its own list. Its staff pages stay closed. It's never any site, as a page that hides the form inside it could trick someone into sending a letter.
- **Without the browser's storage.** The form keeps what's typed in `sessionStorage` as someone goes from step to step, and stops if the browser refuses it, as one that blocks third-party storage can in an iframe. Instead it's kept in the page's own memory, which moving between the steps doesn't clear, with `sessionStorage` only for a reload. Then nothing depends on storage. The form uses no cookies. PauseAI UK's form shares this code, so it would also start working for someone whose browser blocks storage, where now it says it can't go on.
- **Turnstile**, the check for bots, runs in our page, so it needs our address and not the chapter's.
- **Consent and privacy.** The form's pages load no analytics, so need no cookie banner. They name the controller, and link to its privacy policy in a new tab.
- **Height.** Our page tells the page around it how tall it is, and a few lines for the chapter to paste, with the iframe, fit it.

## What chapter staff see

Germany's staff pages are its own, at its own address, and show nothing of another country's. They need three parts the site already has: Campaigns, Politicians and Supporters.

- **For each letter**: whether it's waiting, sent, bounced or replied to, and whether the member has answered what it asked. Gmail doesn't say whether a letter was delivered or read, so neither can the site.
- **For each member**: how many letters they've had, their replies, and where they stand on each ask.
- **For the campaign**: how many letters were sent, and the replies still to check.

An admin at the chapter ticks what each person can open. The supporter's name and words show only to those with Supporters. Everyone else sees "Constituent wrote", as now. Every staff member needs a Google account in Global's Workspace. PauseAI UK's staff see nothing of Germany's unless they're given an account there.

**Later: passing replies on.** A chapter may want its members' replies in a tool of its own. The simplest way is for that tool to ask this site, with a key of the chapter's, for the replies since it last asked. Each has the member's ID, the campaign, the date and what the reply said. It leaves out the supporter's name and address, though a reply's own words can name them. So it waits until the consent and the privacy policy say so, and until a letter deleted here is deleted there too.

## Data protection and erasure

A letter shows a political opinion, which is special category data, in Germany as in the UK. Before anything is released:

- **`docs/data-protection.md`** gets a section for the German organisation, as March to Freeze AI has: its controller, its condition for holding political opinions, its processors, how long letters are kept, and who can see them.
- **A privacy policy in German**, in the controller's name. PauseAI UK's doesn't change.
- **An impact assessment**, for the controller.
- **Erasure** works as it does now, by organisation. The new column goes with the letter it's on. It empties the German letters inbox too, once that's the organisation's own setting.
- **No new processor** of this site's. The German postcode lookup uses none, where the UK's sends postcodes to postcodes.io.

## The first release

One campaign, the Bundestag alone, one letter to one member, with replies relayed, staff pages for the chapter, and the form both on its own page and in an iframe. If the proposal is agreed, it has the consent, the page to withdraw it and the set time for deleting letters. It has no Landtage (the parliaments of the Länder), no European Parliament, no broadcasts, and passes no replies on.

## Sweden second

Sweden tests whether the next country is mostly data. Its parliament, the Riksdag, has [open data](https://data.riksdagen.se/), free to use with credit, and PauseAI Sverige has a site of its own.

**Data alone:** its organisation, its parliament's entry and the class that reads its list, its list of postcodes, its words, and its letters domain and inbox. Its list gives most members' official email addresses, which Germany's doesn't. Each municipality is in one constituency, so no city has to be narrowed.

**Not data:**

- **IDs.** The Riksdag's are up to 13 digits, some starting with 0, such as `0725043815911`, which our whole-number column can't hold. The column becomes text, in a migration. It could go in Germany's, so that Sweden needs none but its organisation's row and its house.
- **Many members to a constituency.** There are 29 constituencies, with 41 sitting members in Stockholms län's list alone. So the choice of member needs a search box, which Germany's form needs as well, where it offers a Land's.
- **Substitutes.** A member on leave has one, who sits in their place. The list says which members are sitting, so the import takes those.

So after Germany, Sweden is one pull request of data and one small migration. A country whose postcodes no open list places would take more.

## Build order

Each is a small pull request. My time is for writing it with its tests. The checks add about 25 minutes to each, and reviews are on top.

| # | Pull request | My time | Migration | Can start before the questions are answered |
| --- | --- | --- | --- | --- |
| 1 | Reading the Bundestag, its members' addresses and the postcode list | Done, on this branch | No | Yes |
| 2 | The form works with no browser storage | 15 min | No | No: it changes PauseAI UK's form |
| 3 | A postcode finds a list of members, with the UK behind the same contract | 40 min | No | No: it changes PauseAI UK's code |
| 4 | The form's components and words taken from the organisation, and a page's language | 45 min | No | No: the same |
| 5 | Each organisation's own letters inbox | 30 min | No | No: the same |
| 6 | The Bundestag as a body, with its import | 40 min | Yes | No |
| 7 | The German organisation: its pages, staff pages and the redirect from `/de`, sending only to made-up members | 60 min | Its row, in 6 | No |
| 8 | The form in an iframe, for the sites each country lists | 20 min | No | No |
| 9 | Consent, withdrawing it, and deleting letters after a set time | 50 min | Its column, in 6 | No, and not before the proposal is agreed |
| 10 | The cities' postcodes narrowed | A volunteer's | No | Yes |
| 11 | German words, the privacy policy and the record of processing | People's | No | The words, yes |
| 12 | Real letters turned on | 5 min | No | No, and not before the data protection questions are settled |

Numbers 2 to 5 change no page that a visitor to pauseai.uk would notice, but for number 2's one case.

**On this branch now**, used by nothing yet:

- `scripts/german-postcodes.mjs`, which makes the postcode list. The list itself isn't committed, as that waits on the licence question below.
- `lib/politicians/bundestag.ts`, which reads the members, makes their addresses, and picks those to offer for a Wahlkreis, leaving out any parties it's told to.

## Work a volunteer in Germany could take

Each stands alone, and the first three can start before the rest is agreed:

- **Check the German data**: the postcode list against addresses they know, and the email pattern and its exceptions.
- **Narrow the 18 cities' postcodes**, by laying the Wahlkreis map over the postcodes. This is the largest piece, and the form needs it.
- **Write the German words**: the form, the emails, the letter and the greeting. People write these, never an agent.
- **The Landtage**, once the Bundestag works. abgeordnetenwatch.de has all 16 in the same form, so each is a body with an entry. Their constituencies aren't the Bundestag's, so each needs a postcode list of its own.
- **The European Parliament**, which PauseAI Deutschland's tool has. Germany elects its members with no constituencies, so it needs no postcode at all.

## Questions for Francis

1. Is this wanted in this repo, and may the pull requests that change code PauseAI UK uses (2 to 5) start?
2. Are the table changes right? Is `politicians.country` renamed to `region`, and do politicians' IDs become text now, for Sweden?
3. May the repo hold a file under the Open Database License? If not, the postcode list has to be loaded from elsewhere.
