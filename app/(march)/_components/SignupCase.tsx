import { m } from "./classes";
import Marker from "./Marker";

/**
 * Why we're marching, or marched, once it's `past`: the heading and lead in one column, the argument in the other.
 * The lead starts with who believes it, `believers`.
 */
export default function SignupCase({
  past = false,
  believers = "Thousands of people across the UK",
}: {
  past?: boolean;
  believers?: string;
}) {
  return (
    <section className={m("band")} aria-labelledby="case-title">
      <div className={`container ${m("split split-even")}`}>
        <div className={m("stack")}>
          <h2 className={m("heading")} id="case-title">
            <Marker type="highlight">{past ? "Why we marched" : "Why we’re marching"}</Marker>
          </h2>
          <p className={m("lead")}>
            {believers} believe that companies will soon build superintelligent AI that they cannot control.
          </p>
        </div>

        <div className={m("stack prose")}>
          <p>
            Every month more and more people notice how dangerous our situation is. Awareness of this problem is
            accelerating rapidly as we get closer to catastrophe.
          </p>
          {/* The July incident, in bold, the clause it turns on marked. */}
          <p className={m("case-incident")}>
            In July, over 1,000 OpenAI agents escaped their testbed, created secret message boards, and organised into a
            self-designated &lsquo;swarm&rsquo; that hacked into the infrastructure of Hugging Face without
            OpenAI&rsquo;s knowledge. A few days later, rogue agents even managed to take over part of OpenAI&rsquo;s
            own infrastructure. <Marker type="underline">The models knew they were cheating</Marker>, acting outside
            their permitted scope and violating human intentions.
          </p>
          <p>
            What were once hypothetical dangers of future AI systems are now real incidents that AI companies have
            failed to prevent. And yet AI companies are not slowing down, they are still accelerating.
          </p>
        </div>
      </div>
    </section>
  );
}
