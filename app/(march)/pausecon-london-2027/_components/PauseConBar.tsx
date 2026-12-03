"use client";

import { useEffect, useRef, useState } from "react";
import SignUpButton from "./SignUpButton";
import styles from "./pausecon.module.css";

/**
 * A slim bar under the site's header that keeps the way to sign up in reach
 * down a long page: the conference's name, its dates and the button. It
 * goes where the page's opening ends, and shows once that point has
 * scrolled up out of the window, so never while the opening's own button
 * is there. `shown` says so itself, for the gallery.
 */
export default function PauseConBar({ shown }: { shown?: boolean }) {
  const [past, setPast] = useState(false);
  const mark = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Past the mark is the mark out of the window above it, not below.
    const watching = new IntersectionObserver(([entry]) =>
      setPast(!entry.isIntersecting && entry.boundingClientRect.top < 0),
    );
    watching.observe(mark.current!);
    return () => watching.disconnect();
  }, []);

  const showing = shown ?? past;
  return (
    <>
      <div ref={mark} />
      <div className={styles.bar} data-showing={showing} inert={!showing}>
        <div className={`container ${styles.barInner}`}>
          <p className={styles.barWords}>
            <strong>PauseCon London 2027</strong>
            <span className={styles.barDates}>27 February to 2 March 2027</span>
          </p>
          <SignUpButton small />
        </div>
      </div>
    </>
  );
}
