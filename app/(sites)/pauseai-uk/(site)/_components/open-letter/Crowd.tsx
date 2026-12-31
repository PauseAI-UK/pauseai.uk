"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";
import type { Signatory, Signatures } from "@/lib/open-letters/open-letters";
import { signatureAt, type CrowdPlan } from "./crowd-plan";
import { showCrowd } from "./draw-crowd.client";
import { LOOKS } from "./figures.client";
import styles from "./OpenLetter.module.css";

/** The student pointed at, and where to put their card in the crowd's box. */
type Pointed = { signer: Signatory; x: number; y: number };

/**
 * An open letter's crowd: a student for each signature, who walk in to spell
 * `spells`, in the gowns of the letter called `name`, or are there at once for someone who asked for less motion.
 * Pointing at one, or tapping them, shows whose signature it is, if they
 * chose to be named. The page lists the names too, so a screen reader is
 * told nothing of the drawing.
 */
export default function Crowd({
  name,
  spells,
  signatures: { count, named },
}: {
  name: OpenLetterName;
  spells: readonly string[];
  signatures: Signatures;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [plan, setPlan] = useState<CrowdPlan | null>(null);
  const [pointed, setPointed] = useState<Pointed | null>(null);

  useEffect(
    () =>
      showCrowd(canvas.current!, {
        words: spells,
        looks: LOOKS[name],
        count,
        still: matchMedia("(prefers-reduced-motion: reduce)").matches,
        arrived: (next) => {
          setPlan(next);
          setPointed(null);
        },
      }),
    [name, spells, count],
  );

  function point(e: PointerEvent<HTMLCanvasElement>) {
    if (!plan) return;
    const box = e.currentTarget.getBoundingClientRect();
    const number = signatureAt(plan, { x: e.clientX - box.left, y: e.clientY - box.top });
    const signer = named.find((one) => one.number === number);
    if (!signer) return setPointed(null);
    const { to } = plan.students[signer.number - 1];
    setPointed({ signer, x: (to.x / box.width) * 100, y: (to.y / box.height) * 100 });
  }

  return (
    <div className={styles.crowd} data-arrived={plan !== null}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        aria-hidden
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={(e) => e.pointerType === "mouse" && setPointed(null)}
      />
      {pointed && (
        <p
          className={styles.tip}
          data-side={pointed.x > 50 ? "left" : "right"}
          style={{ left: `${pointed.x}%`, top: `${pointed.y}%` }}
        >
          <strong>{pointed.signer.name}</strong>
          {pointed.signer.college && <span>{pointed.signer.college}</span>}
        </p>
      )}
    </div>
  );
}
