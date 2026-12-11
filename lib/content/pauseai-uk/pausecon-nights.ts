// Every word of PauseCon UK 2027's nights form, which someone whose bed
// is approved reaches by their own link
// (app/(sites)/(pauseai-uk)/(march)/pausecon-uk-2027/nights/[token]). The questions and the
// note on donating are the organisers', and each answer is kept with its
// question exactly as it's worded here (lib/conferences/pausecon-nights.ts).
import { site } from "./site";

export const pauseConNightsCopy = {
  // The page's title in a browser's tab.
  meta: { title: "Your accommodation at PauseCon UK 2027" },
  title: "Your accommodation at PauseCon UK 2027",

  emergency: {
    label: "Emergency contact name and phone number",
    hint: "Someone we can contact in an emergency while you're staying with us.",
  },
  nights: {
    label: "Which nights do you need accommodation?",
    // Under a night's date, for the first night the conference offers, and for its last.
    first: "If you're arriving the night before Saturday's training",
    last: "Limited places: only if you can't get home after the lobby finishes at 5pm",
  },
  together: {
    label: "Is there anyone you'd like to stay with?",
    hint: "Please give their full name. We'll do our best to put you together, but can't promise.",
  },
  access: {
    label: "Do you have any accessibility needs for your accommodation?",
    hint: "For example step-free access or a ground floor room.",
  },
  confirm: {
    label: "I understand that PauseAI is paying for my accommodation, and I confirm I will definitely come.",
    // Under the box, around our email address.
    hint: "If something changes, please email",
    email: site.contactEmail,
    after: "as soon as possible.",
  },
  donate: {
    title: "Optional donation",
    // The note's words, and the button at their end that opens Stripe's page.
    body: "PauseCon is one of PauseAI's biggest events, and accommodation is one of its largest costs. If you can, please consider a donation towards your stay. We suggest £100, but any amount helps, and it won't affect your place.",
    button: "Donate here",
  },

  submit: "Send",
  submitting: "Sending…",
  // In the form's place once it's sent.
  done: "Thanks! We'll email you your accommodation details soon. Please book your travel now. See you at PauseCon!",

  // In the form's place for a link that's already been used, and one that doesn't work.
  sent: {
    title: "You've told us the nights you'd like to stay already",
    body: "If something has changed, please email",
  },
  broken: {
    title: "This link doesn't work",
    body: "Please check you've used the whole link from your email, or email us at",
  },

  errors: {
    emergency: {
      missing: "Please give someone we can contact in an emergency.",
      check: "Please make this shorter.",
    },
    nights: "Please choose at least one night.",
    together: "Please make this shorter.",
    access: "Please make this shorter.",
    confirm: "Please tick the box to confirm you'll come.",
    // Above the button: something to fix further up, or the form couldn't be sent at all.
    fix: "Please check the answers marked above.",
    failed: "Sorry, your answers didn't go through. Please try again.",
  },
};
