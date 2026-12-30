// Every word of PauseCon UK 2027's sign-up form and of what follows it
// (app/(sites)/pauseai-uk/(march)/pausecon-uk-2027/sign-up), and how its pages are named
// to a browser. The questions are the organisers', and each is kept with
// its answer exactly as it's worded here
// (lib/conferences/pausecon-uk-2027.ts). The words of its own page are
// in that page's components.
import { marchSignupCopy } from "./march-signup";
import { site } from "./site";

export const pauseConSignupCopy = {
  // PauseCon's own page: its title in a browser's tab and a search result, and the line under it there.
  page: {
    title: "PauseCon UK 2027",
    description:
      "Five events over four days of training, talks and a special guest panel in London, from 27 February to 2 March 2027, ending in a mass lobby of Parliament.",
  },
  // The form's page: the same.
  meta: {
    title: "Sign up for PauseCon UK 2027",
    description:
      "Sign up for PauseCon UK 2027, in London from 27 February to 2 March 2027. Sign-ups close on Friday 12 February 2027.",
  },
  title: "Sign up for PauseCon UK 2027",
  // Above the title: the way back to the conference's page, for someone who wants to know more before signing up.
  back: "← More about PauseCon UK 2027",
  // Under the title: where and when, and when sign-ups close.
  when: "London, 27 February to 2 March 2027.",
  closes: "Sign-ups close on Friday 12 February 2027.",
  // What the page says in the form's place before staff have set the conference up.
  notOpen: "Sign-ups for PauseCon UK 2027 aren't open yet. Please come back soon.",

  events: {
    title: "Events",
    days: "Which days would you like to come to?",
    // Each event's tick box, by the day (PAUSECON_DAYS): its name, as the page's strip of days has it, when it is,
    // its start and finish as its Luma event has them, and what happens.
    day: {
      saturday: {
        name: "Training and Canvassing",
        when: "Saturday 27 February",
        times: "10am to 5pm",
        what: "training in the morning, canvassing in the afternoon",
      },
      sunday: {
        name: "Talks and Workshops",
        when: "Sunday 28 February",
        times: "10am to 5pm",
        what: "talks, workshops and time to meet other PauseAI members",
      },
      panel: {
        name: "Special Guest Panel",
        when: "Sunday 28 February",
        times: "7pm to 9pm",
        what: "headline speakers, limited places",
      },
      monday: {
        name: "Talks and Poster Competition",
        when: "Monday 1 March",
        times: "10am to 5pm",
        what: "talks and workshops in the morning, poster competition in the afternoon",
      },
      lobby: {
        name: "Parliament Lobby",
        when: "Tuesday 2 March",
        times: "11am to 5pm",
        what: "lobbying MPs in Parliament",
      },
    },
    bed: "Will you need accommodation?",
    bedHint:
      "PauseAI UK can provide free accommodation for a limited number of people travelling from outside London. If you say yes, we'll ask a few more questions, and if we can offer you a place we'll email you a second form for the details.",
    // In the hint's place once accommodation has closed (PAUSECON_BEDS_CLOSE), when No is chosen and Yes can't be.
    bedClosed: "It's too late to book accommodation now. You can still sign up for the events.",
    yes: "Yes",
    no: "No",
  },

  about: {
    title: "About you",
    name: "Full name",
    email: "Email",
    emailHint:
      "We'll register you on Luma with this email for each day you've chosen. If you don't have a Luma account yet, one will be created for you.",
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

  // Access needs, what to know, and the code of conduct (their words are `about`'s).
  taking: {
    title: "Taking part",
  },

  // The last part, above the button, answered Yes or No by everyone: Yes signs them up for the march too.
  // "Would you like to also sign up for the [March to Freeze AI] on Saturday 13 March 2027?", the link to the
  // march's page.
  march: {
    title: "March",
    before: "Would you like to also sign up for the ",
    link: "March to Freeze AI",
    after: " on Saturday 13 March 2027?",
    // Under the question.
    hint: "Your help will make it the biggest AI safety march ever.",
  },

  // Asked only of those who ask for accommodation.
  more: {
    title: "Getting to know you",
    intro: "The panel and accommodation have limited places, so we'd like to know a bit more about you.",
    adult: "Are you 18 or over?",
    // Under it, to someone who says they aren't.
    under18:
      "The panel and the accommodation are for people aged 18 or over. You can still come to the other days. To sign up for those, go back to Events above, turn off the Special Guest Panel, and choose No for accommodation.",
    involved: "How have you been involved with PauseAI before, if at all?",
    concerned: "Why are you concerned about the development of AI?",
    why: "Why do you want to come to PauseCon?",
  },

  consent: marchSignupCopy.form.consent,
  submit: "Sign up for PauseCon",
  submitting: "Signing up…",
  privacy: "We only use your data to organise and improve our campaigns. See our",
  privacyLink: marchSignupCopy.form.privacyLink,

  // What's wrong, under the field it's about.
  errors: {
    days: "Please choose at least one day.",
    bed: {
      missing: "Please say whether you need accommodation.",
      // To someone who opened the form before accommodation closed and sent it after, asking for a bed.
      closed: "Sorry, it's now too late to book accommodation. Please choose No to sign up for the events.",
    },
    name: {
      missing: marchSignupCopy.errors.missing("full name"),
      check: marchSignupCopy.errors.check("full name"),
    },
    email: { missing: marchSignupCopy.errors.emailMissing, invalid: marchSignupCopy.errors.emailInvalid },
    phone: { missing: marchSignupCopy.errors.missing("mobile number"), invalid: marchSignupCopy.errors.phoneInvalid },
    uk: "Please say whether you live in the UK.",
    postcode: {
      missing: marchSignupCopy.errors.missing("postcode"),
      check: "Please enter a UK postcode.",
    },
    address: {
      missing: "Please enter the first line of your address.",
      check: "Please check the first line of your address.",
    },
    access: "Please make this shorter.",
    conduct: "Please tick the box to agree to the code of conduct.",
    adult: "Please say whether you're 18 or over.",
    answer: { missing: "Please answer this question.", long: "Please make this shorter." },
    march: "Please choose Yes or No for the march.",
    // Above the button: something to fix further up, or the form couldn't be sent at all.
    fix: "Please check the answers marked above.",
    failed: "Sorry, your sign-up didn't go through. Please try again.",
  },

  // After sending, in the form's place.
  done: {
    title: "Thank you for signing up to PauseCon UK 2027!",
    // At the end of each event they chose: what became of it, in a tag.
    status: {
      registered: "Registered",
      pending: "Waiting for approval",
      retrying: "Registering soon",
      "not-registered": "Not registered",
    },
    // Beside an event Luma declined them for: the link to its page on Luma. An event Luma failed for has none, as the
    // site tries again.
    onLuma: "Register on Luma",
    // The march's row, after the events, for someone who said Yes to it and is signed up, with its name from `march`.
    march: { when: "Saturday 13 March", times: "12pm to 3pm" },
    // Under the events: a note for each thing that became of any of them, said once.
    day: {
      registered: "Luma has emailed you a confirmation for each event you're registered for.",
      pending:
        "Where places are limited, we look at every request ourselves. We'll email you as soon as we've decided.",
      retrying:
        "Luma was too busy to register you for every event just now. We'll try again in a few minutes, and Luma will email you a confirmation for each one.",
      "not-registered":
        "We couldn't register you for every event. Use the link beside any we missed to register on Luma yourself.",
    },
    // To someone coming to the lobby who lives in the UK, once staff have made the lobby's campaign, a card of its
    // own under the thanks: its heading, what to do and why now, and the button to the campaign's letter, filled in
    // with their name, address, postcode and email.
    write: {
      title: "Ask your MP to meet you",
      body: "Write to your MP now to say you're coming to Parliament on 2 March and ask them to meet you there. It takes a couple of minutes.",
      button: "Write to your MP",
    },
    // To someone who asked for accommodation, a card of its own under the thanks: its heading, then the sentence.
    bedTitle: "Accommodation requested",
    bed: "We have your request for accommodation. If we can offer you a place, in a week or so we'll email you a second form for the details.",
    // Under it: a donation, which changes nothing about their place, and the button that opens Stripe's page to give one.
    donation:
      "If we provide your accommodation, we suggest a donation of £100 per person. Any amount helps, and it won't affect your place.",
    donate: "Donate",
    back: "Back to PauseCon UK 2027",
  },

  // In the form's place, to someone who has signed up already with the email they gave.
  already: {
    title: "You've already signed up",
    body: "Someone has already signed up for PauseCon UK 2027 with this email address. To change anything about your sign-up, email",
    email: site.contactEmail,
  },
};
