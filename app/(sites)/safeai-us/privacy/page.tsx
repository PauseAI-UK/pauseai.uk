import type { Metadata } from "next";
import type { ReactNode } from "react";
import { freezeSite } from "@/lib/content/safeai-us/march";
import { PAUSEAI_UK_ORGANISATION, siteMailbox, ALLIANCE_ORGANISATION } from "@/lib/organisations";
import { m } from "../../_components/classes";
import FreezeProse from "../_components/FreezeProse";

export const metadata: Metadata = {
  title: { absolute: `Privacy Policy — ${freezeSite.name}` },
  description: "⁂ How Safe AI Alliance US collects, uses and protects your personal data.",
  alternates: { canonical: "/privacy" },
};

/** The mailbox a person writes to about their data, Safe AI Alliance US's staff's shared one. */
const HELLO = siteMailbox(ALLIANCE_ORGANISATION, "hello");

const hello = (
  <a className={m("inline-link")} href={`mailto:${HELLO}`}>
    {HELLO}
  </a>
);

/** A section's heading. */
const Heading = ({ children }: { children: ReactNode }) => <h2 className={m("subheading")}>{children}</h2>;

/**
 * Safe AI Alliance US's privacy policy, which the March to Freeze AI's form
 * links to under every sign-up it keeps but PauseAI UK's. The facts behind
 * it are in docs/data-protection.md.
 */
export default function FreezePrivacyPage() {
  return (
    <FreezeProse>
      <h1 className={m("heading")}>Privacy Policy</h1>
      <p className={m("hint")}>Last updated: 18 December 2026</p>

      <p>
        ⁂ The March to Freeze AI is run by <strong>Safe AI Alliance US</strong>, a project fiscally sponsored by Ban
        RSI, 2108 N St, Ste N, Sacramento CA 95816, United States. We decide how your data is used. If you have any
        questions about it, email us at {hello}.
      </p>

      <Heading>⁂ What we keep when you sign up</Heading>
      <p>
        ⁂ When you sign up on this site, we keep what you put on the form: your name and email address, and, where the
        form asks for them, your phone number, your ZIP code, or your country and city. We also keep when you signed up,
        and which link brought you here if it said.
      </p>
      <p>
        ⁂ If you sign up for the march in London, or from the United Kingdom, your details go to PauseAI UK and not to
        us, under{" "}
        <a
          className={m("inline-link")}
          href={`${PAUSEAI_UK_ORGANISATION.origin}/privacy`}
          target="_blank"
          rel="noreferrer"
        >
          its privacy policy
        </a>
        .
      </p>

      <Heading>⁂ What we use it for</Heading>
      <ul>
        <li>⁂ To know how many people to expect at a march.</li>
        <li>⁂ To register you for the march you chose, on Luma, which emails you a confirmation.</li>
        <li>⁂ To email you about the march and our campaigns, until you unsubscribe.</li>
        <li>⁂ To text you, if you ticked the box for texts.</li>
        <li>
          ⁂ To work out roughly where you are, from your ZIP code or city, so we can tell you when a march is set up
          near you.
        </li>
      </ul>
      <p>
        ⁂ If you are outside the United States, we rely on your consent, which you give by signing up. You can take it
        back at any time by unsubscribing or by emailing us.
      </p>

      <Heading>⁂ Passing your details to a march’s organisers</Heading>
      <p>
        ⁂ Marches in other cities are organised by local groups. If you asked to be told about a march near you, and a
        group sets one up there, we may pass your name, email address and city to that group, so it can invite you. We
        do not pass your details to anyone else, and we do not sell them.
      </p>

      <Heading>⁂ Events and Luma</Heading>
      <p>
        ⁂ Our events run on Luma. When you register for one of our events, or follow our calendar there, Luma gives us
        your name, your email address, the events you registered for and, where an event asked, your phone number and
        your answers to its questions. We keep these with your sign-up, as one record of you.
      </p>

      <Heading>⁂ Political opinions</Heading>
      <p>
        ⁂ Signing up for a march shows a political opinion. We keep that only to organise the marches and our campaigns,
        and only our staff who need it can see it.
      </p>

      <Heading>⁂ How we contact you</Heading>
      <p>
        ⁂ Every email we send has a link to unsubscribe. Reply STOP to a text to stop texts. You can see and change what
        we send you on the{" "}
        <a className={m("inline-link")} href="/contact-preferences">
          contact preferences page
        </a>
        .
      </p>

      <Heading>⁂ Who processes this data for us</Heading>
      <ul>
        <li>⁂ Netlify: hosting the site and its database.</li>
        <li>⁂ Cloudflare: backups, and Turnstile, the form’s anti-spam check.</li>
        <li>⁂ Luma: events and registrations.</li>
        <li>⁂ Postmark: sending email.</li>
      </ul>
      <p>
        ⁂ These companies keep the data in the United States, and some of it in the European Union. This site has no
        analytics and no advertising cookies.
      </p>
      <p>
        ⁂ Our lists of cities and ZIP codes come from{" "}
        <a className={m("inline-link")} href="https://www.geonames.org/" target="_blank" rel="noreferrer">
          GeoNames
        </a>
        , which is sent nothing about you.
      </p>

      <Heading>⁂ How long we keep it</Heading>
      <p>
        ⁂ We keep your details until you ask us to erase them. Our backups delete them within 90 days after that. After
        erasure we keep only that you asked us to stop contacting you, or that an email to you bounced, so we never
        contact you again.
      </p>

      <Heading>⁂ Your rights</Heading>
      <p>
        ⁂ You can ask for a copy of your data, or to correct or erase it, or object to how we use it: email {hello} from
        the address we hold for you. We reply within a month. If you are in the European Union or the United Kingdom,
        you can also complain to your data protection authority.
      </p>

      <p>⁂ When we change this policy, we change the date at the top.</p>
    </FreezeProse>
  );
}
