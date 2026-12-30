"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { CardMotion } from "./card-motion";
import { m } from "./classes";

type Card = "form" | "after";

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What a card is handed to take its part in the swap: where it is in it, and what to call once it has left. */
export type CardSwap = { motion: CardMotion; onLeft: () => void };

/** What the card after the form is handed: the email they gave, and what starts the form again for someone else. */
export type AfterCard = CardSwap & { email: string; again: () => void };

type FormSwap = CardSwap & { onRegistered: (email: string) => void };

/** The form's card, drawn by `render` with what it needs for the swap. */
function FormCard({ render, ...card }: FormSwap & { render: (card: FormSwap) => ReactNode }) {
  return render(card);
}

/**
 * The register band's cards, one at a time, each swapped in place for the
 * next: the march's `form`, then, once someone has registered, what comes
 * `after` it, which is told the email they gave and can start the form
 * again for someone else. Each fades down and out and the next up and in,
 * or under reduced motion swaps at once; then the new card's top is brought
 * to the top of the window, under the header, and focus moves to whatever
 * in it is marked `data-focus-first`. What comes after keeps the room the
 * form had, blank below it where it's shorter, so the page under it stays
 * where it was and the card can still reach the top of the window.
 */
export default function SignupCards({
  form,
  after,
}: {
  form: (card: FormSwap) => ReactNode;
  after: (card: AfterCard) => ReactNode;
}) {
  const [card, setCard] = useState<Card>("form");
  const [motion, setMotion] = useState<CardMotion>("still");
  const [next, setNext] = useState<Card>("form");
  // How many swaps there have been, so the first card isn't scrolled to or focused.
  const [swaps, setSwaps] = useState(0);
  // Who registered last, for the card after to say so.
  const [email, setEmail] = useState("");
  // The form's height as it left, which the card after it keeps the room of.
  const [held, setHeld] = useState<number>();
  const wrap = useRef<HTMLDivElement>(null);

  function arrive(to: Card) {
    setCard(to);
    setMotion(reducedMotion() ? "still" : "entering");
    setSwaps((n) => n + 1);
  }

  function goTo(to: Card) {
    if (reducedMotion()) return arrive(to);
    setNext(to);
    setMotion("leaving");
  }

  // The button pressed has gone, so focus (and the screen reader) goes to the
  // new card. focus() alone scrolls badly, so the card's top is first scrolled
  // to the top of the window, under the header (the page's scroll-padding),
  // then the card is focused without scrolling. Not "nearest": a card taller
  // than the window below the header, like the share card on a phone, would
  // be scrolled only until its bottom showed, its top left out of sight.
  useEffect(() => {
    if (swaps === 0) return;
    wrap.current!.scrollIntoView({ block: "start", behavior: reducedMotion() ? "instant" : "smooth" });
    wrap.current!.querySelector<HTMLElement>("[data-focus-first]")!.focus({ preventScroll: true });
  }, [swaps]);

  /** Someone has registered, with `given`: the form leaves, its height kept for what comes after. */
  function registered(given: string) {
    setEmail(given);
    setHeld(wrap.current!.offsetHeight);
    goTo("after");
  }

  const onLeft = () => arrive(next);
  return (
    <div ref={wrap} className={m("card-wrap")} style={{ minHeight: card === "after" ? held : undefined }}>
      {card === "form" && <FormCard render={form} motion={motion} onLeft={onLeft} onRegistered={registered} />}
      {card === "after" && after({ motion, onLeft, email, again: () => goTo("form") })}
    </div>
  );
}
