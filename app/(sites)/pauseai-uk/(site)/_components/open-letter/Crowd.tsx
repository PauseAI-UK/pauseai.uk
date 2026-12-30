"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import type { Signatures } from "@/lib/open-letters/open-letters";
import { signatureAt, type CrowdPlan } from "./crowd-plan";
import { showCrowd } from "./draw-crowd.client";
import styles from "./OpenLetter.module.css";

/** The student pointed at, and where to put their card in the crowd's box. */
type Pointed = { number: number; x: number; y: number };

/**
 * An open letter's crowd: a student for each signature, who walk in to spell
 * `spells`, or are there at once for someone who asked for less motion.
 * Pointing at one, or tapping them, shows whose signature it is, if they
 * chose to be named, or that they're someone at `university`.
 */
export default function Crowd({
  university,
  spells,
  signatures: { count, named },
}: {
  university: string;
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
        count,
        still: matchMedia("(prefers-reduced-motion: reduce)").matches,
        arrived: (next) => {
          setPlan(next);
          setPointed(null);
        },
      }),
    [spells, count],
  );

  function point(e: PointerEvent<HTMLCanvasElement>) {
    if (!plan) return;
    const box = e.currentTarget.getBoundingClientRect();
    const number = signatureAt(plan, { x: e.clientX - box.left, y: e.clientY - box.top });
    if (number === null) return setPointed(null);
    const { to } = plan.students[number - 1];
    setPointed({ number, x: (to.x / box.width) * 100, y: (to.y / box.height) * 100 });
  }

  const signer = pointed && named.find(({ number }) => number === pointed.number);
  return (
    <div className={styles.crowd} data-arrived={plan !== null}>
      <canvas
        ref={canvas}
        className={styles.canvas}
        role="img"
        aria-label={copy.crowd(university, count)}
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
          <strong>{signer ? signer.name : copy.someone(university)}</strong>
          {signer?.college && <span>{signer.college}</span>}
          <span>{copy.signature(pointed.number)}</span>
        </p>
      )}
    </div>
  );
}
