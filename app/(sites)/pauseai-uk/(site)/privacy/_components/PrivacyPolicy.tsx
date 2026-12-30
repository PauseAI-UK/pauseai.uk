import Link from "next/link";
import { CookieSettingsLink } from "@/components/layout/CookieConsent";
import ProsePage, { ProseMeta } from "@/components/ui/ProsePage";
import { ALLIANCE_ORGANISATION } from "@/lib/organisations";

// The privacy policy for PauseAI UK (Safe AI Alliance Ltd).
export default function PrivacyPolicy() {
  return (
    <ProsePage>
      <h1>Privacy Policy</h1>
      <ProseMeta>Last updated: 31 December 2026</ProseMeta>

      <p>
        PauseAI UK is part of the global PauseAI movement and is run in the UK by <strong>Safe AI Alliance Ltd</strong>,
        a private company limited by guarantee registered in England and Wales (company number 17137345), registered
        office 128 City Road, London EC1V 2NX.
      </p>
      <p>
        We decide how your data is used (we&apos;re its &ldquo;data controller&rdquo;), even where a provider below
        stores or sends it for us. If you join PauseAI, your membership is held by <strong>Stichting PauseAI</strong>{" "}
        (the global PauseAI foundation, based in the Netherlands), under{" "}
        <a className="inline-link" href="https://pauseai.info/privacy" target="_blank" rel="noreferrer">
          their privacy policy
        </a>
        . If you have any questions about your data, email us at{" "}
        <a className="inline-link" href="mailto:hello@pauseai.uk">
          hello@pauseai.uk
        </a>
        .
      </p>

      {/* The facts behind the sections below are in docs/data-protection.md. */}

      <h2>Donation data</h2>
      <p>
        Donations are processed by <strong>Stripe</strong>. We receive your name, email, amount, and the date, but never
        your card or bank details. We use this to send you a receipt, keep financial records, and thank you (legal
        basis: our agreement with you, our legal obligation to keep records, and our legitimate interest). If you say
        yes to our wall of thanks, our donate page shows the name you gave and the date you donated (legal basis: your
        explicit consent). To come off, email{" "}
        <a className="inline-link" href="mailto:hello@pauseai.uk">
          hello@pauseai.uk
        </a>
        .
      </p>

      <h2>Website analytics</h2>
      <p>
        If you choose accept, <strong>Google Analytics</strong> and <strong>Google Ads</strong> set cookies that record
        the pages you visit, your approximate location, your device and browser, and which of our ads brought you here
        (legal basis: consent). If you don&apos;t, we set none. You can change your mind at any time with{" "}
        <CookieSettingsLink className="inline-link" /> in the footer.
      </p>
      <p>
        The join form we show from pauseai.info sets Stichting PauseAI&apos;s own Google Analytics cookies, under their
        privacy policy.
      </p>

      <h2>Email your MP</h2>
      <p>
        When you write to your MP through this site, we keep your name, email address, postal address and postcode,
        which campaign and MP you wrote to, the letter you sent, and whether you ticked the box to hear about events and
        ways to help. We send your letter under an address made for you, so your MP&apos;s office never sees your own
        email address, and pass replies both ways. We keep every message. If you copy{" "}
        <a className="inline-link" href="mailto:policy@pauseai.uk">
          policy@pauseai.uk
        </a>{" "}
        into an email to a politician, or forward us one, we keep that too (legal basis: legitimate interest in running
        the campaign, and your consent if you ticked the box).
      </p>

      <h2>Signing up</h2>
      <p>
        When you sign up for an event, such as a march or a conference, we keep what you put on the form, such as your
        name, email, phone number and postcode. We register you on Luma for it, and keep you updated on our campaigns if
        you said yes (legal basis: legitimate interest in running the event, and your consent). If you tell us about
        access needs, we use them only to meet them (legal basis: your explicit consent).
      </p>
      <p>
        The March to Freeze AI&apos;s sign-up form is on both this site and its own site. Whichever you use, if you sign
        up to march in the UK your details come to us, and we use them as described above. Sign-ups for other countries
        go to the March to Freeze AI, under{" "}
        <a href={`${ALLIANCE_ORGANISATION.origin}/privacy`} target="_blank" rel="noreferrer">
          its privacy policy
        </a>
        .
      </p>
      <p>
        When you join our WhatsApp community, we keep your profile name, number, the groups you&apos;re in, and our
        chat, with any postcode and email you give in it.
      </p>

      <p>
        ⁂ When you sign one of our open letters, we keep your name, university email address, college and whether
        you&apos;re a student, a member of staff or a former student, and email you a link to confirm it. We show your
        name and college publicly on the letter&apos;s page only if you tick the box for that. If you don&apos;t use the
        link, we delete what you gave us after 7 days.
      </p>

      <h2>Saved in your browser</h2>
      <p>This site keeps a few things in your browser:</p>
      <ul>
        <li>Your letter to your MP while you write it, until you close the tab.</li>
        <li>Your PauseCon sign-up while you fill it in, until you close the tab.</li>
        <li>Your designs in the collateral maker, until you clear your browser&apos;s data.</li>
        <li>Your choice about cookies, until you change it or clear your browser&apos;s data.</li>
      </ul>

      <h2>Events and Luma</h2>
      <p>
        Our events run on Luma. When you register for or host an event, or follow our calendar, Luma gives us your name,
        email address, the events you registered for and, where an event asked, your phone number, your postcode and the
        first line of your address. While you&apos;re registered for an event, we may email or text you about it.
        Cancelling on Luma stops that. If you unsubscribe from the calendar&apos;s emails, we stop emailing you about
        other events.
      </p>

      <h2>Supporters and political opinions</h2>
      <p>
        We bring your letters, sign-ups and event registrations together into one record, and work out roughly where you
        are from your postcode or city, to invite you to things near you. If you joined PauseAI, live in the UK, and
        agreed to share your details with PauseAI UK, Stichting PauseAI shares your membership with us too. Taking part
        in a PauseAI campaign shows a political opinion, which is special category data. We hold it as a not-for-profit
        body with a political aim (UK GDPR Article 9(2)(d)), and we don&apos;t disclose it outside PauseAI UK without
        your consent. Only staff with permission can see these records.
      </p>

      <h2>How we contact you</h2>
      <p>
        We email you PauseAI UK Updates if you asked for them on one of our forms, joined PauseAI UK as a member, said
        you’d like to volunteer, or are on our Luma calendar. Every email has a link to unsubscribe.
      </p>
      <p>We text you on WhatsApp if you asked for texts, or said you’d like to volunteer. Reply STOP to stop them.</p>
      <p>
        Change what you get on the{" "}
        <Link className="inline-link" href="/contact-preferences">
          contact preferences page
        </Link>
        .
      </p>
      <p>
        Before each email or text goes, we check your address or number against Stichting PauseAI’s records, so if
        you’ve asked PauseAI not to email or text you, we won’t. When you unsubscribe from us, we tell Stichting
        PauseAI. If you stop all bulk email, their emails stop too.
      </p>
      <p>If you reply to one of our emails or texts, we keep your reply.</p>

      <h2>Who processes this data for us</h2>
      <ul>
        <li>Stripe: donations.</li>
        <li>Luma: events and registrations.</li>
        <li>Postmark: sending and receiving email.</li>
        <li>Meta (WhatsApp): sending and receiving texts.</li>
        <li>Google (Gmail): sending and receiving email, including your letters to your MP.</li>
        <li>Netlify: hosting the site and its database.</li>
        <li>Cloudflare: backups, and Turnstile, the anti-spam check.</li>
        <li>postcodes.io: looking up postcodes; it keeps nothing.</li>
        <li>Anthropic (Claude): reading replies to our WhatsApp waiting room, to keep bots out.</li>
      </ul>
      <p>
        We do not sell your personal data. Where a provider is outside the UK, the transfer is protected by UK adequacy
        regulations or the UK International Data Transfer Agreement.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep donation records for 6 years, as UK law requires, and everything else until you ask us to erase it. Our
        backups delete it within 90 days after that. After erasure we keep only that you asked us to stop contacting
        you, or that an email to you bounced, so we never contact you again.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of your data, or to correct or erase it, or object to how we use it: email{" "}
        <a className="inline-link" href="mailto:hello@pauseai.uk">
          hello@pauseai.uk
        </a>{" "}
        from the address we hold for you. We reply within a month. You can also complain to the{" "}
        <a className="inline-link" href="https://ico.org.uk/" target="_blank" rel="noreferrer">
          ICO
        </a>
        .
      </p>

      <p>When we change this policy, we change the date at the top.</p>
    </ProsePage>
  );
}
