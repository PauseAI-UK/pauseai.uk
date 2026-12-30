// Where each student in an open letter's crowd stands and how they walk
// there: the arithmetic, apart from the drawing (./draw-crowd.client.ts). The
// same letter with the same signatures always makes the same crowd, so
// a signature keeps its student on every visit.

/** The most students drawn, to keep a phone quick. The count beside the crowd is always the whole of it. */
export const MOST = 3000;
/** Places in the words before anyone more has to squeeze in: fewer signatures than this leave the words' outline showing. */
const ROOM = 520;
/** How far a student starts from their place, in their own heights, and the longest one waits before setting off, in ms. */
const STROLL = 1.6;
const WAIT = 900;
/** How long a walk takes, in ms, at least and at most. */
const WALK = [1100, 2300] as const;
/** When everyone has arrived. */
export const ARRIVED = WAIT + WALK[1];
/** The steps drawn of one stride, and how many strides a walk takes. */
export const STEPS = 12;
const STRIDES = 3;
/** A student's height, in a drawing's pixels (./figures.client.ts). */
const HEIGHT = 140;

export type Point = { x: number; y: number };
/** One student: `scale` is a drawing's pixels to the crowd's. */
export type Student = { from: Point; to: Point; wait: number; walk: number; look: number; pose: number };
export type CrowdPlan = { students: Student[]; scale: number };

/** Numbers from 0 to 1 that look random and are the same every time, by mulberry32. */
function numbersFrom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Places `gap` apart, in staggered rows, wherever `inside` says the words are. */
function placesApart(inside: (x: number, y: number) => boolean, width: number, height: number, gap: number): Point[] {
  const places: Point[] = [];
  for (let y = gap / 2, row = 0; y < height; y += gap * 0.9, row++) {
    for (let x = ((row % 2) * gap) / 2; x < width; x += gap * 1.05) if (inside(x, y)) places.push({ x, y });
  }
  return places;
}

/**
 * The crowd of `count` in a box of `width` by `height`, `inside` the words,
 * which cover `area` of its pixels: each student with a place in the words,
 * and a start a short walk from it. Of `looks` looks and `poses` poses.
 */
export function planCrowd(
  count: number,
  words: { inside: (x: number, y: number) => boolean; area: number },
  { width, height, looks, poses }: { width: number; height: number; looks: number; poses: number },
): CrowdPlan {
  if (words.area === 0) return { students: [], scale: 0 };
  const crowd = Math.min(count, MOST);
  const need = Math.max(ROOM, crowd);
  let gap = Math.sqrt(words.area / need) * 1.08;
  let places = placesApart(words.inside, width, height, gap);
  while (places.length < need && gap > 1) {
    gap *= 0.98;
    places = placesApart(words.inside, width, height, gap);
  }
  const random = numbersFrom(1);
  const between = (low: number, high: number) => low + random() * (high - low);
  // Shuffled, so the first few to sign are spread over the words.
  for (let i = places.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [places[i], places[j]] = [places[j], places[i]];
  }
  const scale = Math.max(0.13, Math.min(0.42, gap / 44));
  const students = places.slice(0, crowd).map((place) => {
    const angle = between(0, Math.PI * 2);
    const far = between(0.4, 1) * STROLL * HEIGHT * scale;
    // Feet a little lower than the place, so that the body fills the letter.
    const to = { x: place.x, y: place.y + 48 * scale };
    return {
      to,
      from: {
        x: Math.max(0, Math.min(width, to.x + Math.cos(angle) * far)),
        y: Math.max(0, Math.min(height, to.y + Math.sin(angle) * far)),
      },
      wait: between(0, WAIT),
      walk: between(...WALK),
      look: Math.floor(between(0, looks)),
      pose: Math.floor(between(0, poses)),
    };
  });
  return { students, scale };
}

/** Where a student is `ms` after the crowd set off: their feet, and the step and direction (0 to 7) of their walk, or null standing. */
export function whereAt(
  { from, to, wait, walk }: Student,
  ms: number,
): Point & { step: { n: number; way: number } | null } {
  const t = Math.max(0, Math.min(1, (ms - wait) / walk));
  if (t === 1) return { ...to, step: null };
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const way = (Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) + 8) % 8;
  return { x: from.x + dx * t, y: from.y + dy * t, step: { n: Math.floor(t * STRIDES * STEPS) % STEPS, way } };
}

/** Which signature's student is nearest `at`, counting from 1; null where none is close. Once the crowd has arrived. */
export function signatureAt({ students, scale }: CrowdPlan, at: Point): number | null {
  let nearest = Math.max(12, 45 * scale);
  let found: number | null = null;
  students.forEach(({ to }, i) => {
    const distance = Math.hypot(to.x - at.x, to.y - 60 * scale - at.y);
    if (distance < nearest) [nearest, found] = [distance, i + 1];
  });
  return found;
}
