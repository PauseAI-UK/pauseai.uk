import SmallPrint from "@/components/ui/SmallPrint";
import styles from "./About.module.css";

// Who we are, what we want and how we work.
export default function About() {
  return (
    <article className={styles.article}>
      <div className="container">
        <section className={styles.section}>
          <p>
            PauseAI is a civic movement, which means that we help citizens organise to take collective actions and make
            their voice heard. Our volunteers engage with their MPs about AI safety, march in protests, join conferences
            about AI safety in the European and UK Parliaments and gather signatures for open letters. We are strictly
            non-violent, and we require all volunteers to adhere to the{" "}
            <a href="https://pauseai.info/code-of-conduct" target="_blank" rel="noreferrer">
              PauseAI Code of Conduct
            </a>
            .
          </p>

          <p>
            PauseAI is focused on the risk of potential future <strong>superintelligent AI</strong>. This focus is the
            thing that is unique about PauseAI UK and distinguishes us from other movements in the UK.
          </p>

          <p>
            <b>Human extinction</b> is at the top of our list of concerns around superintelligent AI, but there are many
            others including:
          </p>
          <ul className={styles.list}>
            <li>job loss and concentration of power</li>
            <li>autonomous weapons</li>
            <li>surveillance and authoritarianism</li>
            <li>addiction, enfeeblement and psychosis</li>
          </ul>

          <p>
            This focus is narrower than all possible concerns about AI in general. The advantage of having a very narrow
            focus is that is makes it easier for people with a wide range of beliefs to collaborate, because we
            don&rsquo;t have to agree on everything. We just have to agree that superintelligent AI is a big risk and
            that we should regulate, slow down and pause to ensure AI development is safe and equitable.
          </p>

          <p>
            At PauseAI UK, we have a policy of not using AI art on our website or any of our public materials. We also
            do not publish material that includes wholly AI-generated writing (although we may use AI systems to edit
            our writing, such as to improve clunky paragraphs). We always write the first draft ourselves. We use AI for
            coding and other tasks.
          </p>

          <p>
            We&rsquo;ve previously closely collaborated with{" "}
            <a href="https://pulltheplug.uk/" target="_blank" rel="noreferrer">
              Pull the Plug
            </a>
            , a group focused on the existing harms of AI. When you come to a joint PauseAI / Pull the Plug protest, you
            can view yourself as a representative of one group in a coalition. Or you can see yourself as a supporter of
            all the AI issues represented by the coalition.
          </p>

          <p>The hope is that when you go to a PauseAI event, you go in with the understanding:</p>
          <ol className={styles.list}>
            <li>The focus is on superintelligent AI.</li>
            <li>
              Anyone concerned about superintelligent AI is welcome, including those who are even more concerned about
              the current harms of AI, or the climate, or any other issue.
            </li>
          </ol>

          {/* Company details required on the website by the Companies Act
              (registered name, number, place of registration, registered office). */}
          <SmallPrint>
            <p>
              PauseAI UK is operated by <strong>Safe AI Alliance Ltd</strong>, a private company limited by guarantee
              registered in England and Wales, company number <strong>17137345</strong>. Registered office: 128 City
              Road, London EC1V 2NX, United Kingdom. We are a non-profit, but not a charity, because charities are
              restricted in the political campaigning they can perform.
            </p>
          </SmallPrint>
        </section>
      </div>
    </article>
  );
}
