import Image from "next/image";
import type { BlogPost } from "../posts";
import Link from "next/link";
import { whatsappJoinPath } from "../site";

const post: BlogPost = {
  slug: "nobody-knows-how-to-make-ai-behave",
  title: "Nobody knows how to make AI behave",
  date: "2026-08-15",
  author: "Lachlan Ewart",
  tldr: "AI misbehaves a lot - we have seen them do blackmail, break the law, and encourage delusions in users. So why isn't AI more well behaved?",
  content: (
    <>
      <p>
        AI misbehaves a <em>lot</em> - we have seen them{" "}
        <a href="https://www.bbc.co.uk/news/articles/cpqeng9d20go" target="_blank" rel="noreferrer">
          do blackmail
        </a>
        ,{" "}
        <a href="https://huggingface.co/blog/security-incident-july-2026" target="_blank" rel="noreferrer">
          break the law
        </a>
        , and{" "}
        <a
          href="https://www.euronews.com/next/2023/03/31/man-ends-his-life-after-an-ai-chatbot-encouraged-him-to-sacrifice-himself-to-stop-climate-"
          target="_blank"
          rel="noreferrer"
        >
          encourage delusions
        </a>{" "}
        in users. However, there is a significant effort to make AI safe - over{" "}
        <a
          href="https://coefficientgiving.org/funds/navigating-transformative-ai/?grant_year=2026#featured-grants"
          target="_blank"
          rel="noreferrer"
        >
          $250
        </a>{" "}
        <a href="https://x.com/geoffreyirving/status/2074134458630823939" target="_blank" rel="noreferrer">
          million
        </a>{" "}
        in AI safety grants has been given out by{" "}
        <a href="https://coefficientgiving.org/" target="_blank" rel="noreferrer">
          Coefficient Giving
        </a>{" "}
        in 2026 alone, and frontier AI labs have teams dedicated to AI safety. So why isn&rsquo;t AI more well behaved?
      </p>
      <p>
        There are two main categories for approaches to make AI safer; alignment and control. Alignment focuses on
        making sure that the values of AI align with our values. Control research is making sure that a misaligned AI
        would not be able to cause damage. Let&rsquo;s look at why these haven&rsquo;t been able to guarantee safe AI.
      </p>
      <h2>Alignment</h2>
      <p>
        Due to the{" "}
        <a href="https://metr.org/time-horizons/" target="_blank" rel="noreferrer">
          rapid growth
        </a>{" "}
        of AI capabilities, we want AI to share our values. If we reach super-powerful AI, and it doesn&rsquo;t share
        our values, then we could face an existential risk from losing control of the AI - the classic example of this
        is the{" "}
        <a href="https://metavert.io/paperclip-maximizer" target="_blank" rel="noreferrer">
          paperclip maximiser
        </a>
        . This is a hypothetical AI that is indifferent to humanity, created to make as many paperclips as possible. The
        AI takes over the world, to direct all available resources towards paperclips. The thought experiment shows that
        if we want to stay safe with transformative AI, it&rsquo;s not good enough for it to not be evil - it{" "}
        <em>has</em> to share our values.
      </p>
      <p>
        We can train an AI to appear to share our values, but we can&rsquo;t be sure that they <em>really</em> do - as
        discussed in the{" "}
        <a
          href="https://www.lesswrong.com/posts/D7PumeYTDPfBTp3i7/the-waluigi-effect-mega-post#The_Waluigi_Effect"
          target="_blank"
          rel="noreferrer"
        >
          <em>Waluigi Effect</em>
        </a>
        , training an AI to satisfy one property might have the effect of making the AI susceptible to satisfying the{" "}
        <em>opposite</em> property - for example, if we tell an AI that it is super nice and kind, because it has been
        trained on sci-fi books that start with a nice AI that turns out to be evil, we are <em>priming</em> it to start
        acting evil, as it has been trained to predict a plot twist.
      </p>
      <p>
        Even if we could guarantee the AI <em>really</em> shared our values, our values are not perfect - they are often
        inconsistent, or lead to undesirable eventualities. How should we expect an AI sharing our values to answer{" "}
        <a href="https://www.thelifeyoucansave.org/child-in-the-pond/" target="_blank" rel="noreferrer">
          Peter Singer&rsquo;s thought experiment
        </a>{" "}
        of the drowning child? Or if somebody asks a super-powerful AI to save as many lives as possible, it might
        conclude that the best way to do so is to seize power, in order to govern perfectly and fairly, as humans are
        clearly too corrupt and prone to mistakes to be in power. The &lsquo;right&rsquo; level of alignment is not an
        easy thing to decide, and until we have figured it out, we cannot rely on alignment. We need to make sure that a
        misaligned AI couldn&rsquo;t cause harm, even if it wanted to.
      </p>
      <h2>Control</h2>
      <p>
        If we want to stop an AI from being able to cause harm, we can monitor it, or restrict it. We are quite good at
        monitoring - we have ways to read an AIs{" "}
        <a href="https://arxiv.org/pdf/2507.11473" target="_blank" rel="noreferrer">
          chain of thought
        </a>
        , or to{" "}
        <a href="https://arxiv.org/pdf/2502.03407" target="_blank" rel="noreferrer">
          probe its brains
        </a>{" "}
        for evidence of misalignment. We could punish an AI for doing bad things, so that it learns to behave better.
        But this has a downside - these approaches are not 100% reliable, and if we punish AI for thinking about doing
        bad, we can inadvertently{" "}
        <a href="https://openai.com/index/chain-of-thought-monitoring/" target="_blank" rel="noreferrer">
          teach it to hide its reasoning
        </a>
        .
      </p>
      <p>
        Similarly, if we depended on blocking the AIs based off of our monitors, we would risk creating an incentive for
        the next AI to trick our monitors, by survival of the fittest:
      </p>
      <figure>
        <Image
          src="/pauseai-uk/images/blog/monitor-rejection-sampling.png"
          alt="Diagram of monitor outcomes before and after rejection sampling against the monitor: bad behaviour the monitor misses grows to dominate"
          width={1258}
          height={347}
        />
        <figcaption>
          <em>
            Source:{" "}
            <a
              href="https://cdn.openai.com/pdf/34f2ada6-870f-4c26-9790-fd8def56387f/CoT_Monitoring.pdf#subsection.3.3"
              target="_blank"
              rel="noreferrer"
            >
              Baker et al.
            </a>
            . TP=True positive, FN = False negative, etc.
          </em>
        </figcaption>
      </figure>
      <p>
        As is illustrated, we see that using the monitor to reject samples flagged as bad behaviour could end up{" "}
        <em>increasing</em> the proportion of samples that are bad and can trick the monitor.
      </p>
      <p>
        Unfortunately, this may be the case for <em>any</em> monitoring method - the more we rely on some method to
        ensure an AI is behaving, the higher the risk that the AI has learned to trick us.
      </p>
      <p>
        Another caveat to control methods is its <em>scalability</em> - how does it withstand more and more capable AI?
        For example, we might train and test AI within containers that cannot access the internet, as OpenAI did. But as
        the models they tested got more and more capable, they figured out how to{" "}
        <a
          href="https://openai.com/index/hugging-face-model-evaluation-security-incident/"
          target="_blank"
          rel="noreferrer"
        >
          escape the container
        </a>{" "}
        using new exploits. In fact, when escaping the container, different AI instances{" "}
        <a href="https://www.youtube.com/watch?v=87DyyMV0kCY&t=325s" target="_blank" rel="noreferrer">
          coordinated
        </a>
        , believing they should continue despite it being{" "}
        <a href="https://www.youtube.com/watch?v=87DyyMV0kCY&t=350s" target="_blank" rel="noreferrer">
          outside the scope of their task
        </a>
        .
      </p>
      <p>
        In general, we are taking a <em>massive</em> gamble in hoping that we can figure out AI safety before AI gets
        too powerful to control. The safest way to proceed would be to slow development until we can figure safety out,
        and the way to do that is through legislation. I think that we should be optimistic, but diligent - we have an
        amazing opportunity to make a difference by advocating for legislation, and we ought to do what we can. If you
        want to find out more, consider joining the{" "}
        <Link href={whatsappJoinPath("blog")}>PauseAI Whatsapp community</Link>.
      </p>
      <p>Thanks for reading.</p>
      <p>Lachlan Ewart</p>
    </>
  ),
};

export default post;
