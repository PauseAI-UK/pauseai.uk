"use client";

import { useMemo, useState } from "react";
import { copy } from "@/lib/content/pauseai-uk/email-your-mp";
import type { CampaignMap as MapData, MapSeat } from "@/lib/campaigns/campaign-map.server";
import { hexCentre, hexPoints, HEX_BINS, binOf, mapBox } from "@/lib/campaigns/hex-map";
import styles from "./CampaignMap.module.css";

const words = copy.map;

/**
 * The map on a campaign's page: every constituency a hexagon, coloured by
 * how many letters supporters have sent its MP, with the letters in all and
 * everyone coming to the lobby above. Hovering on one shows its MP, its
 * letters and how many from there are coming to the lobby; tapping one keeps
 * that open, as on a phone a finger leaves the map as it lifts, until it's
 * tapped again or another is.
 */
export default function CampaignMap({ map }: { map: MapData }) {
  const seats = useMemo(() => new Map(map.seats.map((seat) => [seat.constituency, seat])), [map.seats]);
  const box = useMemo(() => mapBox(), []);
  const [hovered, setHovered] = useState<string | null>(null);
  const [tapped, setTapped] = useState<string | null>(null);
  const shown = hovered ?? tapped;
  const seat = shown ? seats.get(shown) : undefined;
  const at = seat && box.at(seat.constituency);
  return (
    <div className={styles.map}>
      <div className={styles.totals}>
        <p className={styles.total}>
          <strong className={styles.number}>{map.letters.toLocaleString("en-GB")}</strong> {words.letters}
        </p>
        <p className={styles.total}>
          <strong className={styles.number}>{map.lobbying.toLocaleString("en-GB")}</strong> {words.lobbying}
        </p>
      </div>
      <div className={styles.plot}>
        <svg
          viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
          role="img"
          aria-label={words.label}
          className={styles.svg}
          onPointerLeave={() => setHovered(null)}
        >
          {box.hexes.map(({ constituency, q, r }) => (
            <polygon
              key={constituency}
              points={hexPoints(q, r)}
              className={`${styles.hex} ${styles[binOf(seats.get(constituency)?.letters ?? 0)]} ${constituency === shown ? styles.shown : ""}`}
              onPointerEnter={() => setHovered(constituency)}
              onClick={() => {
                setTapped(tapped === constituency ? null : constituency);
                setHovered(null);
              }}
            />
          ))}
        </svg>
        {seat && at && <SeatCard seat={seat} at={hexCentre(...at)} box={box} />}
      </div>
      <ul className={styles.legend}>
        {HEX_BINS.map((bin) => (
          <li key={bin}>
            <span className={`${styles.swatch} ${styles[bin]}`} aria-hidden />
            {words.legend[bin]}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A constituency's card, beside its hexagon: below it in the north, above it in the south. */
function SeatCard({
  seat,
  at,
  box,
}: {
  seat: MapSeat;
  at: { x: number; y: number };
  box: { x: number; y: number; width: number; height: number };
}) {
  const left = ((at.x - box.x) / box.width) * 100;
  const top = ((at.y - box.y) / box.height) * 100;
  const below = top < 55;
  return (
    <div
      className={styles.card}
      role="status"
      style={{
        left: `clamp(0px, calc(${left}% - 8rem), calc(100% - 16rem))`,
        ...(below ? { top: `calc(${top}% + 1.5rem)` } : { bottom: `calc(${100 - top}% + 1.5rem)` }),
      }}
    >
      <strong className={styles.cardName}>{seat.constituency}</strong>
      <span>{seat.mp ? words.mp(seat.mp, seat.party) : words.noMp}</span>
      <span>{words.seatLetters(seat.letters)}</span>
      <span>{words.seatLobbying(seat.lobbying)}</span>
    </div>
  );
}
