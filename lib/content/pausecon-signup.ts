// Every word of PauseCon London 2027's sign-up form and of what follows it
// (app/(march)/pausecon-london-2027/sign-up), and how its pages are named
// to a browser. The questions are the organisers', and each is kept with
// its answer exactly as it's worded here
// (lib/conferences/pausecon-london-2027.ts). The words of its own page are
// in that page's components.
import { marchSignupCopy } from "./march-signup";
import { site } from "./site";

export const pauseConSignupCopy = {
  // PauseCon's own page: its title in a browser's tab and a search result, and the line under it there.
  page: {
    title: "PauseCon London 2027",
    description:
      "⁂ Five events over four days of training, talks and a headline evening panel in London, from 27 February to 2 March 2027, ending in a mass lobby of Parliament.",
  },
  // The form's page: the same.
  meta: {
    title: "Sign up for PauseCon London 2027",
    description:
      "⁂ Sign up for PauseCon London 2027, in London from 27 February to 2 March 2027. Sign-ups close on Friday 12 February 2027.",
  },
  title: "Sign up for PauseCon London 2027",
  // Above the title: the way back to the conference's page, for someone who wants to know more before signing up.
  back: "← More about PauseCon London 2027",
  // Under the title: where and when, and when sign-ups close.
  when: "London, 27 February to 2 March 2027.",
  closes: "Sign-ups close on Friday 12 February 2027.",
  // What the page says in the form's place before staff have set the conference up.
  notOpen: "⁂ Sign-ups for PauseCon London 2027 aren't open yet. Please come back soon.",

  events: {
    title: "Events",
    days: "Which days would you like to come to?",
    // Each event's tick box, by the day (PAUSECON_DAYS): its name, as the page's strip of days has it, when it is,
    // its start and finish as its Luma event has them, and what happens.
    day: {
      saturday: {
        name: "Training and canvassing",
        when: "Saturday 27 February",
        times: "10am to 5pm",
        what: "training in the morning, canvassing in the afternoon",
      },
      sunday: {
        name: "Talks and workshops",
        when: "Sunday 28 February",
        times: "10am to 5pm",
        what: "talks, workshops and time to meet other PauseAI members",
      },
      panel: {
        name: "Headline panel",
        when: "Sunday 28 February",
        times: "6:30pm to 8:30pm",
        what: "special guest panel, limited places",
      },
      monday: {
        name: "Talks and poster competition",
        when: "Monday 1 March",
        times: "10am to 5pm",
        what: "talks and workshops in the morning, poster competition in the afternoon",
      },
      lobby: {
        name: "Lobby of Parliament",
        when: "Tuesday 2 March",
        times: "11am to 5pm",
        what: "lobbying MPs in Parliament",
      },
    },
    bed: "Will you need accommodation?",
    bedHint:
      "PauseAI can book accommodation for a limited number of people travelling in from outside London. If you say yes, we'll ask a few more questions, and if we can offer you a place we'll email you a second form for the details.",
    yes: "Yes",
    no: "No",
  },

  about: {
    title: "About you",
    name: "Full name",
    email: "Email",
    emailHint:
      "We'll register you on Luma with this email for each day you've ticked. If you don't have a Luma account yet, one will be created for you.",
    phone: "Mobile number",
    // The march form's words for its number, as a sentence, as this form's other hints are.
    phoneHint: `${marchSignupCopy.form.phoneHint}.`,
    access: "Do you have any access needs we should know about for the events?",
    optional: marchSignupCopy.form.optional,
    accessHint:
      "For example step-free access, seating, a hearing loop, or anything else that would help you take part.",
    // Above the code of conduct's box: each a sentence or two, its first words in bold.
    notes: [
      {
        lead: "PauseCon will be photographed and filmed",
        rest: " throughout, and we cannot leave individuals out of photos. This material may be used on PauseAI's website and in any other media.",
      },
      {
        lead: "Food may not be provided at every session",
        rest: ", so please bring your own lunch and snacks.",
      },
    ],
    // "I have read and agree to follow the PauseAI [code of conduct].", the link to it.
    conduct: { before: "I have read and agree to follow the PauseAI ", link: "code of conduct", after: "." },
    conductUrl: "https://pauseai.info/code-of-conduct",
  },

  // Asked only of those who tick the lobby: whether they live in the UK, and of those who do, where, for their
  // MP. The first line of the address is what the lobby's Luma event asks, too.
  lobby: {
    title: "Meeting your MP",
    intro:
      "On the lobbying day, you'll meet your own MP. To find out who your MP is, and to prefill the letter you'll send to them asking to meet them, we need your exact address.",
    // Asked first: only someone who lives in the UK has an MP to meet, and is asked the two below.
    uk: "Do you live in the UK?",
    postcode: "Postcode",
    address: "First line of your address",
  },

  // The last part, above the button: access needs, what to know, and the code of conduct (their words are `about`'s).
  taking: { title: "Taking part" },

  // Asked only of those who tick the panel or ask for accommodation.
  more: {
    title: "Getting to know you",
    intro: "The panel and accommodation have limited places, so we'd like to know a bit more about you.",
    adult: "Are you 18 or over?",
    // Under it, to someone who says they aren't.
    under18:
      "The panel and the accommodation are for people aged 18 or over. You can still come to the other days. To sign up for those, untick the panel and choose No for accommodation.",
    involved: "How have you been involved with PauseAI before, if at all?",
    concerned: "Why are you concerned about the development of AI?",
    why: "Why do you want to come to PauseCon?",
    // "I confirm I have signed up to the [PauseAI march on Saturday 10 April 2027]", the link to the march's sign-up.
    march: { before: "I confirm I have signed up to the ", link: "PauseAI march on Saturday 10 April 2027" },
  },

  consent: marchSignupCopy.form.consent,
  submit: "Sign up for PauseCon",
  submitting: "⁂ Signing up…",
  privacy: marchSignupCopy.form.privacy,
  privacyLink: marchSignupCopy.form.privacyLink,

  // What's wrong, under the field it's about.
  errors: {
    days: "⁂ Please tick at least one day.",
    bed: "Please say whether you need accommodation.",
    name: {
      missing: marchSignupCopy.errors.missing("full name"),
      check: marchSignupCopy.errors.check("full name"),
    },
    email: { missing: marchSignupCopy.errors.emailMissing, invalid: marchSignupCopy.errors.emailInvalid },
    phone: { missing: marchSignupCopy.errors.missing("mobile number"), invalid: marchSignupCopy.errors.phoneInvalid },
    uk: "⁂ Please say whether you live in the UK.",
    postcode: {
      missing: marchSignupCopy.errors.missing("postcode"),
      check: "⁂ Please enter a UK postcode.",
    },
    address: {
      missing: "Please enter the first line of your address.",
      check: "⁂ Please check the first line of your address.",
    },
    access: "⁂ Please make this shorter.",
    conduct: "Please tick the box to agree to the code of conduct.",
    adult: "Please say whether you're 18 or over.",
    answer: { missing: "Please answer this question.", long: "⁂ Please make this shorter." },
    march: "Please tick the box to confirm you've signed up to the march.",
    // Above the button: something to fix further up, or the form couldn't be sent at all.
    fix: "Please check the answers marked above.",
    failed: "⁂ Sorry, your sign-up didn't go through. Please try again.",
  },

  // After sending, in the form's place.
  done: {
    title: "⁂ Thank you for signing up to PauseCon London 2027!",
    // A line for each day they ticked, after the day's name: what became of it.
    day: {
      registered: "⁂ You're registered. Luma has emailed you a confirmation.",
      pending: "⁂ Places are limited, so we look at every request ourselves. We'll email you as soon as we've decided.",
      "not-registered": "⁂ We couldn't register you for this one.",
    },
    // After a day that didn't register: the link to its page on Luma.
    onLuma: "⁂ Register for it on Luma",
    // To someone who asked for accommodation.
    bed: "⁂ We have your request for accommodation. If we can offer you a place, we'll email you a second form for the details.",
    // Under it: a donation, which changes nothing about their place, and the link to give one.
    donation:
      "⁂ If we provide your accommodation, we suggest a donation of £100 per person. Any amount helps, and it won't affect your place.",
    donate: "⁂ Donate",
    // To anyone waiting for a decision: that an email says so too.
    emailed: "⁂ We've emailed you to say we have your request.",
    back: "⁂ Back to PauseCon London 2027",
  },

  // In the form's place, to someone who has signed up already with the email they gave.
  already: {
    title: "⁂ You've already signed up",
    body: "⁂ Someone has already signed up for PauseCon London 2027 with this email address. To change anything about your sign-up, email",
    email: site.contactEmail,
  },
};

/** A day in one line, as the page after sending names it: "Saturday 27 February, 10am to 5pm: training in the morning…". */
export function pauseConDayLine(day: keyof typeof pauseConSignupCopy.events.day): string {
  const { when, times, what } = pauseConSignupCopy.events.day[day];
  return `${when}, ${times}: ${what}`;
}
