import Link from "next/link";
import { novemberMarch } from "@/lib/content/pauseai-uk/march";
import { Film, Photos, Shot } from "./Photos";
import { EntryList, EntryText, TimelineEntry } from "./TimelineEntry";
import styles from "./Timeline.module.css";
import { TimelineList } from "./TimelineList";

// Everything PauseAI UK has done, newest first. Each entry is a TimelineEntry;
// its text and photos are written out here.
export default function Timeline() {
  return (
    <section className={styles.timeline}>
      <div className="container">
        <TimelineList>
          <TimelineEntry
            id="can-politics-keep-pace-with-ai"
            month="November"
            year="2026"
            title="Can Politics Keep Pace with AI?"
          >
            <EntryText>
              <p>
                Two days after our March Against AI Extinction, we held a parliamentary conference at the Palace of
                Westminster. On 23 November, MPs, peers and AI researchers came together to discuss how UK policy can
                respond to the risks from the most powerful AI systems.
              </p>
              <p>The conference featured speakers including:</p>
              <EntryList>
                <li>
                  <strong>Sir Tim Gowers</strong>, Fields Medal-winning mathematician.
                </li>
                <li>
                  <strong>Baroness Shami Chakrabarti</strong>, Labour peer and former director of Liberty.
                </li>
                <li>
                  <strong>Iqbal Mohamed MP</strong>, for Dewsbury and Batley (Independent).
                </li>
                <li>
                  <strong>Andrea Miotti</strong>, founder and CEO of ControlAI.
                </li>
                <li>
                  <strong>Bambos Charalambous MP</strong>, for Southgate and Wood Green (Labour), who gave the closing
                  keynote.
                </li>
              </EntryList>
              <p>
                Chaired by our director Joseph Miller, the panel covered how AI could be used in cyberattacks, what
                happens if developers lose control of powerful systems, and what the UK can learn from legislation
                elsewhere. The audience then put their questions to the panel.
              </p>
              <p>
                <a className="inline-link" href="https://luma.com/pauseai-conf-nov26" target="_blank" rel="noreferrer">
                  See the conference programme.
                </a>
              </p>
            </EntryText>
            <Photos count={2}>
              <Shot
                href="/pauseai-uk/images/parliament-conference-nov-2026/panel.jpg"
                src="/pauseai-uk/images/parliament-conference-nov-2026/panel-thumb.jpg"
                alt="Panellists at microphones in a wood-panelled committee room at the Palace of Westminster"
                sizes="(max-width: 520px) 100vw, (max-width: 860px) 50vw, 375px"
              />
              <Shot
                href="/pauseai-uk/images/front-page-hero-optimized/parliament-nov-2026-question.webp"
                src="/pauseai-uk/images/front-page-hero-optimized/parliament-nov-2026-question.webp"
                alt="An audience member holding a microphone to ask the panel a question at the November parliamentary conference"
                sizes="(max-width: 520px) 100vw, (max-width: 860px) 50vw, 375px"
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry
            id="march-against-ai-extinction"
            month="November"
            year="2026"
            title="March Against AI Extinction"
          >
            <EntryText>
              <p>
                Over 1,000 people marched against AI extinction, right through the heart of London, from All
                Souls&rsquo; Place to Downing Street.{" "}
                <Link href={novemberMarch.path} className="inline-link">
                  See the march&rsquo;s page
                </Link>
                .
              </p>
            </EntryText>
            <Film
              src={novemberMarch.record.film.src}
              poster={novemberMarch.record.film.poster}
              label={novemberMarch.record.film.label}
            />
          </TimelineEntry>

          <TimelineEntry
            id="edinburgh-panel-discussion"
            month="November"
            year="2026"
            title="Edinburgh Panel Discussion"
          >
            <EntryText>
              <p>
                Who is responsible when AI goes wrong? How are Scottish politicians and technical and policy experts
                modelling the threats, uncertainties, opportunities and avenues that lie ahead?
              </p>
              <p>
                We convened a panel of experts and politicians at the Playfair Library in Edinburgh to discuss the
                issues, propose solutions and answer questions from the public, with:
              </p>
              <EntryList>
                <li>
                  <strong>Luke McNally</strong>, Senior Lecturer at the University of Edinburgh in complex systems and
                  AI safety.
                </li>
                <li>
                  <strong>Susan Murray MP</strong>, for Mid Dunbartonshire (Liberal Democrats).
                </li>
                <li>
                  <strong>David Kirkwood MSP</strong>, for South Scotland (Reform), on the cross-party group on Science
                  &amp; Technology.
                </li>
                <li>
                  <strong>Ben Macpherson MSP</strong>, for Edinburgh Northern and Leith (SNP), and former Minister for
                  Innovation, Technology and Tertiary Education.
                </li>
                <li>
                  <strong>Carol Mochan MSP</strong>, for South Scotland (Labour).
                </li>
                <li>
                  <strong>Councillor Lorenzo Martinico</strong>, for Portobello/Craigmillar on the City of Edinburgh
                  Council (Green).
                </li>
                <li>
                  <strong>Michael Rovatsos</strong>, Professor of AI at the University of Edinburgh and former director
                  of the Bayes Centre.
                </li>
                <li>
                  <strong>Jonathan Bostock</strong>, AI alignment researcher at Arcadia Impact.
                </li>
              </EntryList>
            </EntryText>
            <Photos count={4}>
              <Shot
                href="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-audience.jpg"
                src="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-audience-thumb.jpg"
                alt="The audience in the Playfair Library, between its columns and busts, facing the panel and a screen"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              <Shot
                href="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-panel.jpg"
                src="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-panel-thumb.jpg"
                alt="Three panellists at a table, one of them speaking"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              <Shot
                href="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-check-in.jpg"
                src="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-check-in-thumb.jpg"
                alt="Volunteers in PauseAI T-shirts checking in a guest at the door"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              <Shot
                href="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-group.jpg"
                src="/pauseai-uk/images/edinburgh-conference-nov-2026/edinburgh-group-thumb.jpg"
                alt="Speakers, volunteers and guests behind a PauseAI banner in the Playfair Library"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry id="oxford-panel-discussion" month="October" year="2026" title={"Oxford Panel Discussion "}>
            <EntryText>
              <p>
                We held a{" "}
                <a
                  href="https://x.com/PauseAI_UK/status/2114091420386721804"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  panel discussion
                </a>{" "}
                in Oxford, <em>Out of the Loop: Who&apos;s in Charge When AI Builds Itself?</em>, featuring:
              </p>
              <EntryList>
                <li>
                  <strong>Dame Anneliese Dodds</strong>, MP for Oxford East and former Shadow Chancellor.
                </li>
                <li>
                  <strong>Toby Ord</strong>, Senior Researcher at Oxford University&apos;s AI Governance Initiative.
                </li>
                <li>
                  <strong>Ben Harack</strong>, Research Lead at the Oxford Hardware AI Governance Lab.
                </li>
                <li>
                  <strong>Catherine Ge-Wang</strong>, MIRI Technical Governance fellow.
                </li>
              </EntryList>
              <p>
                We talked about the implications of recursive self-improvement and the hard questions of global
                governance of AI.
              </p>
            </EntryText>
            <Photos count={4}>
              <Shot
                href="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-discussion.jpg"
                src="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-discussion-thumb.jpg"
                alt="A panellist speaking into a microphone beside the others at the table"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              <Shot
                href="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-room.jpg"
                src="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-room-thumb.jpg"
                alt="The audience in a lecture theatre watching the panel at the front"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              <Shot
                href="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-speakers.jpg"
                src="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-speakers-thumb.jpg"
                alt="The panel speakers and organisers standing together in the lecture theatre"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
              <Shot
                href="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-table.jpg"
                src="/pauseai-uk/images/oxford-panel-oct-2026/oxford-panel-table-thumb.jpg"
                alt="The panel seated at a table in front of a Keble College slide"
                sizes="(max-width: 768px) 100vw, 50vw"
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry
            id="emergency-protest-downing-street"
            month="September"
            year="2026"
            title={"Emergency Protest outside Downing Street "}
          >
            <EntryText>
              <p>
                In response to the media wave following Jacob Coxon leaving Anthropic over existential safety concerns,
                our volunteers organised an emergency protest in four days, with speakers ranging from AI safety
                researchers to our own volunteers. We had around 100 people show up at this short notice, with coverage
                from{" "}
                <a
                  href="https://www.youtube.com/shorts/TFxdevKHM8s"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  ITV News
                </a>
                ,{" "}
                <a
                  href="https://www.youtube.com/shorts/2JRtI-dDwgc"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  Channel 4
                </a>
                , the{" "}
                <a
                  href="https://www.theguardian.com/technology/2026/sep/18/a-critical-moment-concern-uk-is-not-up-to-speed-in-acting-on-ai-risks"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  Guardian
                </a>
                , and{" "}
                <Link href="/#news" className="inline-link">
                  others
                </Link>
                .
              </p>
              <p>
                Our main message to Andy Burnham was to convene an international pause treaty summit, putting the
                UK&apos;s G20 presidency to good use.
              </p>
            </EntryText>
            <Photos count={4}>
              <Shot
                href="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-group.jpg"
                src="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-group-thumb.jpg"
                alt="Protesters holding a PauseAI banner, placards and a Wheel of P(doom) in front of the gates of Downing Street"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
              <Shot
                href="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-banner.jpg"
                src="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-banner-thumb.jpg"
                alt="Protesters holding a PauseAI banner and placards outside Downing Street"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
              <Shot
                href="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-march.jpg"
                src="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-march-thumb.jpg"
                alt="Volunteers in orange T-shirts chanting and carrying PauseAI signs"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
              <Shot
                href="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-burnham-sign.jpg"
                src="/pauseai-uk/images/downing-street-protest-sept-2026/downing-street-burnham-sign-thumb.jpg"
                alt="A protester holding a sign reading Burnham, block AI oblivion"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry
            id="pausecon-london-2026"
            month="September"
            year="2026"
            title={"PauseCon London and Parliamentary Conference "}
          >
            <EntryText>
              <p>
                We helped PauseAI Global to deliver the next PauseCon in London, bringing around 100 volunteers together
                from around the world and running workshops on social media management, communicating with news outlets,
                and strategy, among other topics. Many new connections were formed and by the end, people had been
                invited into high-impact roles that they would not have otherwise found.
              </p>
              <p>To finish off, we held a Parliamentary conference with audience Q&amp;A on AI policy, featuring:</p>
              <EntryList>
                <li>
                  <strong>Dame Chi Onwurah</strong>, Chair of the Commons Science, Innovation and Technology Committee.
                </li>
                <li>
                  <strong>Iqbal Mohamed MP</strong>, led the December 2025 Westminster Hall debate on AI safety.
                </li>
                <li>
                  <strong>Professor Stuart Russell</strong>, world-renowned AI scientist.
                </li>
                <li>
                  <strong>Lord Tim Clement-Jones</strong>, Co-Chair of the All-Party Parliamentary Group on Artificial
                  Intelligence.
                </li>
                <li>
                  <strong>Lord Lionel Tarassenko</strong>, Crossbench peer and President of Reuben College, Oxford.
                </li>
                <li>
                  <strong>Brando Benifei MEP</strong>, Co-rapporteur and lead architect of the EU AI Act.
                </li>
              </EntryList>
              <p>
                Topics covered ranged from the fact crimes are being committed, but governments are unable to hold
                anyone accountable because AI companies are not liable for the crimes of their AIs, to what needs to
                happen for an international superintelligence ban to come into play.
              </p>
            </EntryText>
            <Photos count={3}>
              <Shot
                href="/pauseai-uk/images/pausecon-london-sept-2026/parliament-conference-hall.jpg"
                src="/pauseai-uk/images/pausecon-london-sept-2026/parliament-conference-hall-thumb.jpg"
                alt="Attendees seated for the Parliamentary conference in the Palace of Westminster"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/pausecon-london-sept-2026/parliament-conference-panel.jpg"
                src="/pauseai-uk/images/pausecon-london-sept-2026/parliament-conference-panel-thumb.jpg"
                alt="Speakers and organisers of the Parliamentary conference gathered at the panel table"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/pausecon-london-sept-2026/pausecon-london-group.jpg"
                src="/pauseai-uk/images/pausecon-london-sept-2026/pausecon-london-group-thumb.jpg"
                alt="PauseCon London attendees gathered for a group photo"
                sizes="(max-width: 768px) 100vw, 66vw"
                wide
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry id="parliamentary-meetings" month="June" year="2026" title="Parliamentary Meetings">
            <EntryText>
              <p>
                Volunteers from across the country contacted their Members of Parliament asking to meet at the House of
                Commons. We met with the following MPs (or their staff members):
              </p>
              <EntryList>
                <li>
                  <strong>Anneliese Dodds MP</strong>, for Oxford East (Labour).
                </li>
                <li>
                  <strong>Sarah Olney MP</strong>, for Richmond Park (Liberal Democrats).
                </li>
                <li>
                  <strong>Jeremy Corbyn MP</strong>, for Islington North (Your Party).
                </li>
                <li>
                  <strong>Monica Harding MP</strong>, for Esher and Walton (Liberal Democrats).
                </li>
                <li>
                  <strong>Chris Vince MP</strong>, for Harlow (Labour).
                </li>
                <li>
                  <strong>Siân Berry MP</strong>, for Brighton Pavillion (Green).
                </li>
                <li>
                  <strong>Dame Meg Hillier MP</strong>, for Hackney South and Shoreditch (Labour Co-op).
                </li>
              </EntryList>
              <p>
                Our conversations were broadly successful, resulting in Chris Vince and Siân Berry writing letters to
                Kanishka Narayan MP (Minister for Artificial Intelligence), Anneliese Dodds and Siân Berry signing
                PauseAI UK&apos;s{" "}
                <a href="https://pauseai.uk/campaigns" className="inline-link" target="_blank" rel="noreferrer">
                  open letter
                </a>
                , and other MPs requested further meetings and briefings.
              </p>
            </EntryText>
            <Photos count={3}>
              <Shot
                href="/pauseai-uk/images/parliament-june-2026/volunteers.jpg"
                src="/pauseai-uk/images/parliament-june-2026/volunteers.jpg"
                alt="PauseAI UK Director Joseph Miller and three volunteers in the House of Commons"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/parliament-june-2026/jeremy-corbyn.jpg"
                src="/pauseai-uk/images/parliament-june-2026/jeremy-corbyn.jpg"
                alt="PauseAI UK Board member David Wood with MP Jeremy Corbyn"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/parliament-june-2026/group-landscape.jpg"
                src="/pauseai-uk/images/parliament-june-2026/group-landscape.jpg"
                alt="PauseAI volunteers gathered on the steps in the House of Commons"
                sizes="(max-width: 768px) 100vw, 66vw"
                wide
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry id="march-for-ai-safety" month="February" year="2026" title="March for AI Safety">
            <EntryText>
              <p>
                We co-organised a march past the offices of OpenAI and Big Tech companies in King&apos;s Cross, London.{" "}
                <strong>It was the largest ever protest focused exclusively on the risks of AI</strong>, with around 300
                people marching and media coverage in{" "}
                <a
                  href="https://www.technologyreview.com/2026/03/02/1133814/i-checked-out-londons-biggest-ever-anti-ai-protest/"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  MIT Technology Review
                </a>
                ,{" "}
                <a
                  href="https://www.independent.co.uk/tech/ai-safety-declaration-steve-bannon-b2932570.html"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  The Independent
                </a>
                ,{" "}
                <a
                  href="https://www.wsj.com/tech/ai/ai-companies-public-relations-ae312d79"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  The Wall Street Journal
                </a>{" "}
                and{" "}
                <Link href="/#news" className="inline-link">
                  others
                </Link>
                .
              </p>
              <p>
                The other organisers included{" "}
                <a href="https://pulltheplug.uk/" className="inline-link" target="_blank" rel="noreferrer">
                  <em>Pull the Plug</em>
                </a>
                , a new group focused on the existing harms of AI. We consider the march a great success of coalition
                building between the historically opposed AI ethics and AI safety interests, with PauseAI and Pull the
                Plug represented in equal numbers.
              </p>
            </EntryText>
            <Photos count={3}>
              <Shot
                href="/pauseai-uk/images/fundraising/march-feb2026-banner.jpg"
                src="/pauseai-uk/images/fundraising/march-feb2026-banner-thumb.jpg"
                alt="PauseAI banner at the head of the March for AI Safety"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/fundraising/march-feb2026-deepmind-walkby.jpg"
                src="/pauseai-uk/images/fundraising/march-feb2026-deepmind-walkby-thumb.jpg"
                alt="Marchers walking past DeepMind offices"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/fundraising/march-feb2026-maxime-speech.jpg"
                src="/pauseai-uk/images/fundraising/march-feb2026-maxime-speech-thumb.jpg"
                alt="Maxime speaking to the protest audience"
                sizes="(max-width: 768px) 100vw, 66vw"
                wide
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry id="pausecon-brussels" month="February" year="2026" title="PauseCon Brussels">
            <EntryText>
              <p>
                We delivered the next PauseCon in Brussels on behalf of Global and again ran two days of training
                workshops for PauseAI organisers from around the world.
              </p>
              <p>
                The final day included a public conference in the European Parliament, featuring several prominent
                speakers, including:
              </p>
              <EntryList>
                <li>
                  <strong>Professor Stuart Russell</strong>, author of the authoritative textbook on AI.
                </li>
                <li>
                  <strong>Brando Benifei MEP</strong>, primary architect of the EU AI Act.
                </li>
                <li>
                  <strong>Victor Negrescu MEP</strong>, Vice-President of the European Parliament.
                </li>
                <li>
                  <strong>Risto Uuk</strong>, Head of European Policy at the Future of Life Institute.
                </li>
              </EntryList>
              <p>
                Brando Benifei discussed the strengths and limitations of the EU AI Act candidly and argued that the Act
                is not merely a product regulation, but that the code of practice can be extended to cover internal
                deployment within AI companies. We hope that PauseAI will be able to work with Mr Benifei to help see
                such changes implemented.
              </p>
              <p>
                Many volunteer projects were initiated over the weekend and several attendees have since held meetings
                with their own MEPs to follow up on the issues discussed.
              </p>
            </EntryText>
            <Photos count={4}>
              <Shot
                href="/pauseai-uk/images/fundraising/brussels-benifei-russell.jpg"
                src="/pauseai-uk/images/fundraising/brussels-benifei-russell-thumb.jpg"
                alt="Panel with Benifei and Russell at PauseCon Brussels"
                sizes="(max-width: 768px) 100vw, 25vw"
                tall
              />
              <Shot
                href="/pauseai-uk/images/fundraising/brussels-panel.jpg"
                src="/pauseai-uk/images/fundraising/brussels-panel-thumb.jpg"
                alt="PauseCon Brussels panel in the European Parliament"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
              <Shot
                href="/pauseai-uk/images/fundraising/brussels-discussion.jpg"
                src="/pauseai-uk/images/fundraising/brussels-discussion-thumb.jpg"
                alt="Attendees discussing during PauseCon Brussels"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
              <Shot
                href="/pauseai-uk/images/fundraising/brussels-russell-interview.jpg"
                src="/pauseai-uk/images/fundraising/brussels-russell-interview-thumb.jpg"
                alt="Stuart Russell interview at PauseCon Brussels"
                sizes="(max-width: 768px) 100vw, 25vw"
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry id="westminster-hall-debate" month="December" year="2025" title="Westminster Hall Debate">
            <EntryText>
              <p>
                We proposed and helped to organise a{" "}
                <a
                  href="https://www.bbc.co.uk/iplayer/episode/m002nr42/westminster-hall-10122025"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  Westminster Hall debate
                </a>{" "}
                in Parliament on AI Safety. We wrote a memo which was sent out to all MPs prior to the debate and also
                helped to draft some proposition speeches, putting us in a strong position to work with those MPs when
                proposing amendments to the Cyber Security and Resilience Bill.
              </p>
            </EntryText>
            <Photos count={1}>
              <Shot
                href="/pauseai-uk/images/fundraising/westminster-hall.jpg"
                src="/pauseai-uk/images/fundraising/westminster-hall-thumb.jpg"
                alt="MP speaking during the Westminster Hall debate on AI safety"
                sizes="(max-width: 768px) 100vw, 640px"
                width={960}
                height={538}
                wide
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry
            id="documentary-screening-in-parliament"
            month="October"
            year="2025"
            title={"Documentary Screening in Parliament "}
          >
            <EntryText>
              <p>
                We held a{" "}
                <a
                  href="https://x.com/MichaelTrazzi/status/1981707497862811916"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  screening
                </a>{" "}
                in the UK Parliament of filmmaker Michaël Trazzi&apos;s documentary about SB-1047, the proposed
                California AI legislation. This helped to educate MPs and Peers about the sorts of AI legislation that
                could be in the UK bill, and the battle with Big Tech that they should expect to face.
              </p>
            </EntryText>
            <Photos count={1}>
              <Shot
                href="/pauseai-uk/images/fundraising/documentary-scott-wiener.jpg"
                src="/pauseai-uk/images/fundraising/documentary-scott-wiener-thumb.jpg"
                alt="Scott Wiener on screen during the Parliament screening"
                sizes="(max-width: 768px) 100vw, 640px"
                width={960}
                height={540}
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry id="book-launch-party" month="September" year="2025" title="Book launch party">
            <EntryText>
              <p>
                Throughout the year, we regularly held social events, which helped to strengthen the sense of community
                that keeps people actively involved in PauseAI for months and years. One highlight was the book launch
                party for <em>If Anyone Builds It, Everyone Dies</em> in September.
              </p>
            </EntryText>
            <Photos count={1}>
              <Shot
                href="/pauseai-uk/images/fundraising/book-launch-alistair.jpg"
                src="/pauseai-uk/images/fundraising/book-launch-alistair-thumb.jpg"
                alt="Alistair reading at the September book launch party"
                sizes="(max-width: 768px) 100vw, 640px"
                width={960}
                height={498}
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry
            id="open-letter-to-demis-hassabis"
            month="August"
            year="2025"
            title="Open Letter to Demis Hassabis"
          >
            <EntryText>
              <p>
                We published an{" "}
                <Link href="/campaigns/dear-sir-demis-2025" className="inline-link">
                  open letter
                </Link>{" "}
                <strong>signed by over 60 UK politicians</strong>, in response to Google DeepMind failing to uphold its
                AI safety commitments. Several of the MPs who signed later spoke in the Westminster Hall debate that we
                helped to organise in December.
              </p>
              <p>
                <a
                  href="https://time.com/7313320/google-deepmind-gemini-ai-safety-pledge/"
                  className="inline-link"
                  target="_blank"
                  rel="noreferrer"
                >
                  The article in TIME
                </a>{" "}
                that broke the story established for the first time that Google DeepMind did not provide the UK AISI
                with pre-deployment access to Gemini 2.5 Pro. Notably, Google did provide AISI with pre-deployment
                access to Gemini 3 Pro a couple of months after the letter was published.
              </p>
            </EntryText>
            <Photos count={1}>
              <Shot
                href="/pauseai-uk/images/fundraising/time-article.png"
                src="/pauseai-uk/images/fundraising/time-article.png"
                alt="TIME article: 60 U.K. Lawmakers Accuse Google of Breaking AI Safety Pledge"
                sizes="(max-width: 768px) 100vw, 640px"
                width={1600}
                height={921}
                wide
              />
            </Photos>
          </TimelineEntry>

          <TimelineEntry id="pausecon-london" month="June" year="2025" title="PauseCon London">
            <EntryText>
              <p>
                We delivered the first PauseAI conference, PauseCon, on behalf of PauseAI Global, bringing together
                around 60 volunteers from around the world for the first time and training them to be better organisers
                and communicators. We welcomed a range of excellent guest speakers from the AI safety community,
                including <strong>Connor Leahy, Rob Miles, David Krueger and Kat Woods</strong>.
              </p>
              <p>
                PauseAI Germany, among others, came away from the event with renewed purpose and went on to organise a{" "}
                <a href="https://www.pause-ai.de/appell" className="inline-link" target="_blank" rel="noreferrer">
                  petition
                </a>{" "}
                signed by 150 German professors. One volunteer, Didier Coeurnelle, was inspired to initiate and fund the
                next PauseCon in Brussels.
              </p>
            </EntryText>
            <Photos count={3}>
              <Shot
                href="/pauseai-uk/images/fundraising/pausecon-london-discussion.jpg"
                src="/pauseai-uk/images/fundraising/pausecon-london-discussion-thumb.jpg"
                alt="PauseCon London attendees in discussion"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/fundraising/pausecon-london-ella-workshop.jpg"
                src="/pauseai-uk/images/fundraising/pausecon-london-ella-workshop-thumb.jpg"
                alt="Ella leading a workshop at PauseCon London"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
              <Shot
                href="/pauseai-uk/images/fundraising/connor-leahy-speaking.jpg"
                src="/pauseai-uk/images/fundraising/connor-leahy-speaking-thumb.jpg"
                alt="Connor Leahy speaking at PauseCon London"
                sizes="(max-width: 768px) 100vw, 33vw"
              />
            </Photos>
          </TimelineEntry>
        </TimelineList>
      </div>
    </section>
  );
}
