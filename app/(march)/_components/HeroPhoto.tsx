import Image from "next/image";
import type { CSSProperties } from "react";
import { m } from "./classes";

/**
 * A hero's photo: at the hero's full height on a desktop, placed so its
 * subject, `focus` per cent of the way across it, is in the middle of the
 * window's right half, its left edge fading into the dark; on a phone a
 * block of its own at the top, showing the part of it at `phone`, an
 * object-position.
 */
export default function HeroPhoto({
  src,
  width,
  height,
  focus,
  phone,
}: {
  src: string;
  width: number;
  height: number;
  focus: number;
  phone: string;
}) {
  const place = {
    "--hero-photo-ratio": `${width} / ${height}`,
    "--hero-photo-focus": `${focus}%`,
    "--hero-photo-phone": phone,
  } as CSSProperties;
  return (
    <div className={m("hero-photo")} style={place}>
      <Image src={src} alt="" fill sizes="100vw" priority />
    </div>
  );
}
