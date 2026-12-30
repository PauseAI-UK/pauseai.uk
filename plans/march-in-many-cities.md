# A march in many cities

The March to Freeze AI is on 13 March 2027, from noon to 3 PM local time, in San Francisco, New York and London. Other cities will follow as groups ask to join. This plan is for adding a city without changing the code.

## Today

A new city's march needs a developer, to add it to `MARCHES` (`lib/marches.ts`) and `MARCH_PLACES` (`lib/events/march-places.ts`). Then staff tell the people near it themselves: on Supporters' People they choose the "Wants a march nearby" tag and Near, within 50 miles, and send those people a broadcast.

## New marches from the Luma calendar

Each city's march is an event on March to Freeze AI's Luma calendar. The site reads the calendar, so a march added there becomes one of the form's choices, and choosing it registers someone for it. With more than a handful of cities, the top of the page asks where someone is, in place of a button for each city.

When a march appears, the site emails everyone who signed up for "somewhere else" within 50 miles of it, once each, to say it's on and how to sign up. Nobody's details are passed to another group: March to Freeze AI tells them itself.

A group that wants to organise a march reaches us as they do now, not through the site.

## For people to do

- Move March to Freeze AI's Luma and Postmark webhooks to marchtofreeze.ai. The old address answers them meanwhile.
- Ask a lawyer whether March to Freeze AI needs a representative in the EU and the UK, and which body its privacy policy should name as responsible. Ask too whether the form is clear enough about who keeps a sign-up, now it's on both sites and each can take the other's.
- If the address of London's event changes on Luma, from `pauseai-march-27`, change `lumaUrl` in `MARCHES` with it.
