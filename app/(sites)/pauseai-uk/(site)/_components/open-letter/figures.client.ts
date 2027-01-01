import "client-only";
import type { OpenLetterName } from "@/lib/content/pauseai-uk/open-letters";

// Draws a stick student in a gown, for an open letter's crowd
// (./draw-crowd.client.ts). Each is a small 3D skeleton and gown, seen from
// slightly above. Units are metres; a metre is METRE pixels of a drawing.

const INK = "#0d0a08";
const HEAD = "#ff9a22";
const CREAM = "#fff6e6";
const CLOTH = [11, 10, 10];
const LIGHT = [74, 69, 65];
const LINING = "#3d3834";
const METRE = 79;
const TILT = 0.576;
const SIN = Math.sin(TILT);
const COS = Math.cos(TILT);

/**
 * A gown: how high above the ground it ends, how much of the arm its sleeves
 * cover, null for a gown with none, and whether a flat strip hangs from the
 * back of each shoulder.
 */
type Gown = { hem: number; sleeve: number | null; streamers: boolean };
const CAMBRIDGE: Gown = { hem: 0.46, sleeve: 0.95, streamers: false };
/** Oxford's two for undergraduates: a scholar's, and the short one of everyone else, a commoner. */
const SCHOLAR: Gown = { hem: 0.46, sleeve: 0.58, streamers: false };
const COMMONER: Gown = { hem: 0.84, sleeve: null, streamers: true };
/** The hem that the gown's folds and trail are drawn for: a shorter gown has less of each. */
const FULL_HEM = 0.46;

/** A drawing's size, in its pixels, and how far down it the feet are. */
export const STUDENT_SIZE = { width: 120, height: 168 };
export const FEET = 137;

export type Look = { gown: Gown; carries: "nothing" | "scarf" | "book"; tall: number };
/** The looks in each letter's crowd. Who gets which says nothing of who signed. */
export const LOOKS: Record<OpenLetterName, readonly Look[]> = {
  cambridge: [
    { gown: CAMBRIDGE, carries: "nothing", tall: 1 },
    { gown: CAMBRIDGE, carries: "scarf", tall: 1.04 },
    { gown: CAMBRIDGE, carries: "book", tall: 0.95 },
    { gown: CAMBRIDGE, carries: "nothing", tall: 0.92 },
  ],
  oxford: [
    { gown: COMMONER, carries: "nothing", tall: 1 },
    { gown: COMMONER, carries: "scarf", tall: 1.03 },
    { gown: COMMONER, carries: "book", tall: 0.94 },
    { gown: SCHOLAR, carries: "nothing", tall: 1.02 },
    { gown: SCHOLAR, carries: "scarf", tall: 0.95 },
    { gown: SCHOLAR, carries: "book", tall: 0.98 },
  ],
};
/** Which way someone standing faces: 0 is towards us, and a quarter turn to the right. */
export const POSES: readonly number[] = [0, 0.42, -0.42, 0.95, -0.95, 1.5, -1.5, 2.6, -2.6];

/** Forwards, to the student's left, and up. */
type Place = readonly [number, number, number];

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const cloth = (light: number) => `rgb(${CLOTH.map((part, i) => Math.round(mix(part, LIGHT[i], light))).join(" ")})`;
/** `n` + 1 numbers evenly from 0 to 1. */
const evenly = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);

/**
 * Draws a student with their feet at 0, 0. `walk` is how far through a
 * stride they are, 0 to 1, or null standing; `angle` is which way they face.
 */
export function drawStudent(c: CanvasRenderingContext2D, look: Look, walk: number | null, angle: number): void {
  const moving = walk !== null;
  const t = (walk ?? 0) * Math.PI * 2;
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)];
  const size = METRE * look.tall;
  /** Each part with how near it is, so the nearest is drawn last. */
  const parts: { near: number; draw: () => void }[] = [];
  /** `walking` or `standing`, whichever they are. */
  const pick = (walking: number, standing: number) => (moving ? walking : standing);

  const leg = (side: number): Place[] => {
    const phase = t + (side < 0 ? Math.PI : 0);
    const thigh = pick(Math.sin(phase) * 0.44, 0);
    const shin = thigh - pick(0.06 + 0.8 * Math.max(0, Math.cos(phase)) ** 1.4, 0.02);
    const apart = side * pick(0.055, 0.085);
    const knee: Place = [Math.sin(thigh) * 0.43, apart, 0.86 - Math.cos(thigh) * 0.43];
    const foot: Place = [knee[0] + Math.sin(shin) * 0.43, apart * 1.1, knee[2] - Math.cos(shin) * 0.43];
    const toe: Place = [foot[0] + 0.1 * Math.cos(shin * 0.6), foot[1] * 1.15, foot[2] + 0.1 * Math.sin(shin * 0.6)];
    return [[0, side * 0.03, 0.86], knee, foot, toe];
  };
  const legs = [leg(1), leg(-1)];
  // The lower foot stays on the ground.
  const ground = Math.min(...legs.flat().map((place) => place[2]));

  /** Where a place is drawn, and how near it is. */
  const at = ([forwards, left, up]: Place) => {
    const x = forwards * sin + left * cos;
    const y = forwards * cos - left * sin;
    const z = up - ground;
    return { x: x * size, y: (y * SIN - z * COS) * size, near: y * COS + z * SIN };
  };
  const trace = (places: Place[], nudge: number, draw: () => void) => {
    const points = places.map(at);
    parts.push({
      near: points.reduce((sum, point) => sum + point.near, 0) / points.length + nudge,
      draw: () => {
        c.beginPath();
        for (const { x, y } of points) c.lineTo(x, y);
        draw();
      },
    });
  };
  const line = (places: Place[], width: number, colour: string, nudge = 0) =>
    trace(places, nudge, () => {
      c.strokeStyle = colour;
      c.lineWidth = width * size;
      c.stroke();
    });
  const patch = (places: Place[], colour: string, nudge = 0) =>
    trace(places, nudge, () => {
      c.fillStyle = colour;
      c.strokeStyle = colour;
      c.lineWidth = 0.5;
      c.closePath();
      c.fill();
      c.stroke();
    });

  const lean = pick(0.045, 0);
  for (const [hip, knee, foot, toe] of legs) {
    line([hip, knee, foot], 0.062, INK);
    line([foot, toe], 0.062, INK);
  }
  line(
    [
      [0, 0, 0.86],
      [lean, 0, 1.4],
    ],
    0.062,
    INK,
  );
  const head = at([lean + 0.03, 0, 1.56]);
  parts.push({
    near: head.near + 0.05,
    draw: () => {
      c.beginPath();
      c.arc(head.x, head.y, 0.135 * size, 0, Math.PI * 2);
      c.fillStyle = HEAD;
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 0.052 * size;
      c.stroke();
    },
  });

  const { hem, sleeve: covers, streamers } = look.gown;
  /** How long the gown is, to a full one's 1. */
  const long = (1.4 - hem) / (1.4 - FULL_HEM);
  // The gown: `u` is -1 to 1 round the back, `q` 0 at the neck and 1 at the hem.
  const gown = (u: number, q: number): Place => {
    const round = u * (Math.PI - pick(0.62, 0.5) - pick(0.25, 0.05) * q);
    const neck = Math.min(1, q / 0.1);
    const below = Math.max(0, (q - 0.1) / 0.9);
    const wide = mix(0.06, 0.185, Math.sin((neck * Math.PI) / 2)) + 0.13 * long * below ** 1.1;
    const deep = mix(0.05, 0.1, neck) + 0.15 * long * below;
    const fold = 1 + 0.085 * q * q * Math.cos(round * 5 + pick(t, 0.6));
    const trail = pick(-(0.21 + 0.04 * Math.sin(2 * t)) * long * q ** 1.7, 0);
    const sway = pick(0.035 * q * q * Math.sin(t - 0.9), 0);
    const lift = pick(0.07 * long * q ** 3 * Math.cos(round) * (1 + 0.5 * Math.sin(2 * t + 1)), 0);
    return [
      lean * (1 - q) - deep * fold * Math.cos(round) + trail,
      wide * fold * Math.sin(round) + sway,
      mix(1.4, hem, q) + lift,
    ];
  };
  const strips = 22;
  for (let i = 0; i < strips; i++) {
    const [u0, u1] = [(i / strips) * 2 - 1, ((i + 1) / strips) * 2 - 1];
    const right = evenly(9).map((q) => gown(u0, q));
    const left = evenly(9).map((q) => gown(u1, q));
    const [a, b, d] = [right[6], left[6], left[8]].map(at);
    const outside = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) < 0;
    // Light comes from the front left of the picture.
    const round = ((u0 + u1) / 2) * Math.PI;
    const nx = Math.sin(round) * cos - Math.cos(round) * sin;
    const ny = -Math.cos(round) * cos - Math.sin(round) * sin;
    const shine =
      Math.max(0, -nx * 0.75 + ny * 0.35) ** 2 * 0.75 + Math.max(0, Math.cos(round * 5 + pick(t, 0.6))) * 0.16;
    patch([...right, ...left.reverse()], outside ? cloth(Math.min(1, shine)) : LINING);
  }

  for (const side of [1, -1]) {
    const holds = look.carries === "book" && side > 0;
    const swing = pick(-Math.sin(t + (side < 0 ? Math.PI : 0)) * 0.42, 0.04);
    const upper = holds ? 0.12 : swing;
    const lower = holds ? 1.5 : swing + pick(0.38, 0.16);
    const out = pick(0.03, 0.05);
    const shoulder: Place = [lean, side * 0.17, 1.33];
    const elbow: Place = [
      shoulder[0] + Math.sin(upper) * 0.29,
      side * (0.2 + out),
      shoulder[2] - Math.cos(upper) * 0.29,
    ];
    const hand: Place = [
      elbow[0] + Math.sin(lower) * 0.27,
      side * (0.2 + out * (holds ? -1 : 1.3)),
      elbow[2] - Math.cos(lower) * 0.27,
    ];
    line([shoulder, elbow, hand], 0.055, INK, 0.05);
    // The sleeve, wider and hanging lower towards the hand.
    if (covers !== null) {
      const sleeve = evenly(7).map((j) => {
        const v = j * covers;
        const [from, to, along] = v < 0.52 ? [shoulder, elbow, v / 0.52] : [elbow, hand, (v - 0.52) / 0.48];
        const [f, s, z] = from.map((part, i) => mix(part, to[i], along));
        const width = 0.055 + 0.05 * j;
        const top: Place = [f + width * 0.75, s + side * 0.03, z + width * 0.35];
        const under: Place = [f - width - pick(0.05 * j, 0), s + side * 0.03, z - 0.03 - 0.15 * j ** 1.8];
        return { top, under };
      });
      const lit = -side * cos > 0.2 ? 0.42 : 0.12;
      patch([...sleeve.map(({ top }) => top), ...sleeve.map(({ under }) => under).reverse()], cloth(lit), 0.09);
    }
    // A strip, flat, down the back from the shoulder.
    if (streamers) {
      const edge = (out: number) =>
        evenly(5).map((q): Place => [
          lean - 0.09 - pick((0.26 + 0.05 * Math.sin(2 * t + side)) * q ** 1.5, 0.03 * q),
          side * (0.185 + out + 0.03 * q),
          1.33 - 0.56 * q + pick(0.07 * q * q, 0),
        ]);
      patch([...edge(-0.03), ...edge(0.035).reverse()], cloth(side * cos < 0 ? 0.4 : 0.1), 0.02);
    }
    if (holds) {
      const [f, s, z] = hand;
      patch(
        [
          [f + 0.02, s - 0.09, z - 0.1],
          [f + 0.02, s + 0.09, z - 0.1],
          [f + 0.02, s + 0.09, z + 0.13],
          [f + 0.02, s - 0.09, z + 0.13],
        ],
        CREAM,
        0.12,
      );
    }
  }
  if (look.carries === "scarf") {
    const ring = evenly(10).map((i): Place => {
      const round = i * Math.PI * 2;
      return [lean + 0.075 * Math.cos(round), 0.085 * Math.sin(round), 1.405];
    });
    line(ring, 0.06, CREAM, 0.16);
    const tail = evenly(6).map((q): Place => [
      lean + pick(-0.07 - 0.3 * q, 0.1 + 0.03 * q),
      pick(0.05 + 0.03 * Math.sin(q * 5 + t), 0.06),
      1.4 + pick(-0.18 * q + 0.035 * Math.sin(q * 6 - 2 * t), -0.36 * q),
    ]);
    line(tail, 0.06, CREAM, 0.16);
  }

  c.lineCap = "round";
  c.lineJoin = "round";
  for (const { draw } of parts.sort((a, b) => a.near - b.near)) draw();
}
