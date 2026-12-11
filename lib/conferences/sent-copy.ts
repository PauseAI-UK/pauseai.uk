// What the site emails someone about their conference sign-up, the same for
// every conference, and the problems signing up reports. Apart from the
// staff pages' words, so rewording an email reaches none of them.
import { defineProblems } from "@/lib/problems";

/** What someone asked for that staff decide: a bed, and the events whose places need approval, by name. */
export type Asked = { bed: boolean; events: string[] };

/** What they asked for, as a sentence's object: "accommodation and a place at the special guest panel". */
function asked({ bed, events }: Asked): string {
  const places = events.map((event) => `a place at ${event}`);
  return [...(bed ? ["accommodation"] : []), ...places].join(" and ");
}

export const conferenceEmailsCopy = {
  // To someone who asked for a bed, or ticked an event whose places need approval, as they sign up: that we have
  // their request and will reply.
  requestReceived: {
    subject: (conference: string) => `We have your request for ${conference}`,
    body: (p: { name: string; conference: string; asked: Asked }) =>
      `Hello ${p.name},\n\nThank you for signing up for ${p.conference}. You asked for ${asked(p.asked)}. Places are limited, so we look at every request ourselves. We'll email you as soon as we've decided.\n\nPauseAI UK`,
  },
  // To someone whose bed staff approve: that it's approved, with their own link to the form that asks which nights
  // they'll stay.
  bedApproved: {
    subject: (conference: string) => `Your accommodation for ${conference}`,
    body: (p: { name: string; conference: string; link: string }) =>
      `Hello ${p.name},\n\nWe can give you accommodation for ${p.conference}. Please tell us which nights you need, and a few things we need to know for your stay, on this form.\n\n${p.link}\n\nThe link is yours alone, so please don't share it.\n\nPauseAI UK`,
  },
  // To someone whose bed staff decline.
  bedDeclined: {
    subject: (conference: string) => `Your accommodation for ${conference}`,
    body: (p: { name: string; conference: string }) =>
      `Hello ${p.name},\n\nThank you for asking for accommodation for ${p.conference}. We're sorry, but we can't give you accommodation this time, as we have only a few places. We'd still love to see you at the conference.\n\nPauseAI UK`,
  },
};

export const conferenceProblems = defineProblems("conferences", {
  // A sign-up with no Luma key set. The person is told which days didn't register, and their sign-up is kept.
  lumaNotConfigured: "A conference sign-up couldn't go to Luma, as its organisation has no Luma key",
});
