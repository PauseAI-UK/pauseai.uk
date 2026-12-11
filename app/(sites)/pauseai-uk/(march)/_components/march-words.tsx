import { site } from "@/lib/content/pauseai-uk/site";
import { m } from "../../../_components/classes";
import HeroPhoto from "../../../_components/HeroPhoto";
import type { MarchLaw } from "../../../_components/SignupDemand";
import type { PressStory } from "../../../_components/SignupPhotos";

// PauseAI UK's words and pictures for the marches' sections
// (app/(sites)/_components/), which have none of their own: each of its
// marches' pages spreads a section's here into that section.

/** The hero's title, the march's name in two parts, and the line under it. */
const HERO_TITLE: [string, string] = ["March Against", "AI Extinction"];
const HERO_LEDE = "Join us for the biggest ever demonstration for AI safety";

/** The photo behind the hero. The woman with the sign is 56% of the way across it. */
const HERO_PHOTO = (
  <HeroPhoto
    src="/pauseai-uk/images/march-signup/hero-march.jpg"
    width={1524}
    height={716}
    focus={56}
    phone="60% 100%"
  />
);

/** Who believes it, at the start of why we're marching. */
const BELIEVERS = "Thousands of people across the UK";

/** The law the march asks for: frontier AI legislation. */
const LAW: MarchLaw = {
  heading: "Frontier AI legislation",
  body: (
    <p>
      The UK has no specific legal standards for AI. No regulator oversees frontier AI development. And UK law does not
      reliably hold developers liable for damage or deaths caused by their models, even when the danger is predictable,
      preventable and uniquely enabled by AI. In short,{" "}
      <strong>
        UK law neither requires developers to guard against frontier AI risks, nor exposes them to any financial
        consequence if they fail to do so.
      </strong>
    </p>
  ),
};

/** The march's demand, under what we want. */
const CALL = "We call on the Prime Minister to introduce frontier AI legislation to prevent catastrophe.";

/** The staircase's photos, from earlier protests: four columns of two. */
const STAIRCASE_PHOTOS = [
  ["staircase-june-2025-1.jpg", "staircase-june-2025-2.jpg"],
  ["staircase-june-2025-3.jpg", "staircase-february-2026-1.jpg"],
  ["staircase-september-2026-1.jpg", "staircase-september-2026-2.jpg"],
  ["staircase-february-2026-2.jpg", "staircase-september-2026-3.jpg"],
].map((column) => column.map((photo) => `/pauseai-uk/images/march-signup/${photo}`));

/*
 * Coverage of PauseAI's protests and of the movement: each outlet's wordmark
 * (public/pauseai-uk/images/march-signup/press, from Wikimedia Commons, The
 * Independent's from English Wikipedia), linked to the story the march's
 * Luma page cites.
 */
const PRESS: PressStory[] = (
  [
    {
      outlet: "BBC",
      href: "https://youtu.be/-0CRojvk1FE?t=146",
      logo: "bbc.svg",
      width: 560,
      height: 160,
      h: 22,
      phoneH: 18,
    },
    {
      outlet: "The Guardian",
      href: "https://www.theguardian.com/technology/2026/mar/06/uk-arts-must-not-be-sacrificed-for-speculative-ai-gains-peers-say",
      logo: "the-guardian.svg",
      width: 295,
      height: 97,
      h: 28,
      phoneH: 23,
    },
    {
      outlet: "MIT Technology Review",
      href: "https://www.technologyreview.com/2026/03/02/1133814/i-checked-out-londons-biggest-ever-anti-ai-protest/",
      logo: "mit-technology-review.svg",
      width: 184,
      height: 92,
      h: 32,
      phoneH: 26,
    },
    {
      outlet: "WIRED",
      href: "https://www.wired.it/article/movimenti-contro-intelligenza-artificiale-mappa-nomi-pauseai-stopai-controlai/",
      logo: "wired.svg",
      width: 125,
      height: 25,
      h: 20,
      phoneH: 16,
    },
    {
      outlet: "Business Insider",
      href: "https://www.businessinsider.com/protesters-accuse-google-deepmind-breaking-promises-ai-safety-2025-6",
      logo: "business-insider.svg",
      width: 1365,
      height: 120,
      h: 12,
      phoneH: 10,
    },
    {
      outlet: "The Wall Street Journal",
      href: "https://www.wsj.com/tech/ai/ai-companies-public-relations-ae312d79",
      logo: "wsj.svg",
      width: 797,
      height: 68,
      h: 13,
      phoneH: 11,
    },
    {
      outlet: "The Independent",
      href: "https://www.the-independent.com/tech/ai-safety-declaration-steve-bannon-b2932570.html",
      logo: "the-independent.svg",
      width: 4909,
      height: 351,
      h: 15,
      phoneH: 12,
    },
  ] satisfies PressStory[]
).map((story) => ({ ...story, logo: `/pauseai-uk/images/march-signup/press/${story.logo}` }));

/** How to help before the day: tabling and flyering, and our email. */
const INVOLVED = (
  <p>
    We&rsquo;re looking for volunteers to help with{" "}
    <a className={m("text-link")} href={site.social.luma} target="_blank" rel="noreferrer">
      tabling and flyering
    </a>{" "}
    to advertise the protest. If you&rsquo;re interested in volunteering for several hours a week, please email{" "}
    <a className={m("text-link")} href={`mailto:${site.contactEmail}`}>
      {site.contactEmail}
    </a>
    .
  </p>
);

/** Who the big tent is, as the register band's sentence starts. */
const MOVEMENT = "PauseAI is";

/** The hero's: its title, the line under it and its photo. */
export const HERO = { title: HERO_TITLE, lede: HERO_LEDE, photo: HERO_PHOTO };

/** Why we're marching's. */
export const CASE = { believers: BELIEVERS };

/** What we want's: the law, the demand, and the link to PauseAI's full proposal. */
export const DEMAND = { law: LAW, call: CALL, proposal: true };

/** The staircase's. */
export const PHOTOS = { photos: STAIRCASE_PHOTOS, press: PRESS };

/** On the day's. */
export const DAY = { involved: INVOLVED };

/** The register band's. */
export const REGISTER = { movement: MOVEMENT };
