import "client-only";
import { ARRIVED, planCrowd, STEPS, whereAt, type CrowdPlan } from "./crowd-plan";
import { drawStudent, FEET, POSES, STUDENT_SIZE, type Look } from "./figures.client";

// Draws an open letter's crowd on a canvas: the words' dashed outline, and
// the students who walk in to fill them (./crowd-plan.ts says where each goes).

/** How finely each drawing of a student is kept: canvas pixels to a drawing's pixel. */
const FINE = 1.25;
const FONT = "Lato, Arial, sans-serif";

/** The words, a line each, filling a box: how each is drawn, and which of the box's pixels they cover. */
function setWords(words: readonly string[], width: number, height: number) {
  const map = document.createElement("canvas");
  map.width = width;
  map.height = height;
  const c = map.getContext("2d", { willReadFrequently: true })!;
  c.font = `900 100px ${FONT}`;
  const size = (width * 0.93 * 100) / Math.max(...words.map((word) => c.measureText(word).width));
  // The letters fill the width, then stretch or squash to fill the height.
  const tall = Math.min(2.5, (height * 0.86) / (size * (0.72 * words.length + 0.16 * (words.length - 1))));
  const line = size * 0.88 * tall;
  const first = height / 2 - (line * (words.length - 1)) / 2 + size * 0.36 * tall;
  /** Calls `draw` for each word, `on` set so that the word is centred at 0, 0. */
  const each = (on: CanvasRenderingContext2D, dots: number, draw: (word: string) => void) => {
    on.font = `900 ${size}px ${FONT}`;
    on.textAlign = "center";
    words.forEach((word, i) => {
      on.setTransform(dots, 0, 0, tall * dots, (width / 2) * dots, (first + i * line) * dots);
      draw(word);
    });
    on.setTransform(1, 0, 0, 1, 0, 0);
  };
  each(c, 1, (word) => c.fillText(word, 0, 0));
  const { data } = c.getImageData(0, 0, width, height);
  let area = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 128) area++;
  const inside = (x: number, y: number) => data[(Math.floor(y) * width + Math.floor(x)) * 4 + 3] > 128;
  const outline = (on: CanvasRenderingContext2D, dots: number) => {
    const thick = Math.max(1.5, Math.min(3.6, size / 60));
    on.strokeStyle = "white";
    on.lineWidth = thick;
    on.lineJoin = "round";
    on.setLineDash([thick * 4, thick * 2.4]);
    each(on, dots, (word) => on.strokeText(word, 0, 0));
    on.setLineDash([]);
  };
  return { inside, area, outline };
}

/** A student in one of `looks` and a step or pose, drawn the first time they're wanted. */
function drawings(looks: readonly Look[]) {
  const kept = new Map<string, HTMLCanvasElement>();
  return (look: number, step: { n: number; way: number } | null, pose: number): HTMLCanvasElement => {
    const key = step ? `${look} ${step.way} ${step.n}` : `${look} ${pose}`;
    let drawing = kept.get(key);
    if (!drawing) {
      drawing = document.createElement("canvas");
      drawing.width = STUDENT_SIZE.width * FINE;
      drawing.height = STUDENT_SIZE.height * FINE;
      const c = drawing.getContext("2d")!;
      c.setTransform(FINE, 0, 0, FINE, (STUDENT_SIZE.width / 2) * FINE, FEET * FINE);
      drawStudent(c, looks[look], step ? step.n / STEPS : null, step ? (step.way * Math.PI) / 4 : POSES[pose]);
      kept.set(key, drawing);
    }
    return drawing;
  };
}

/**
 * Draws the crowd of `count`, in `looks`, spelling `words` on `canvas`, and again
 * whenever the canvas changes size. They walk in, unless `still`. `arrived`
 * is called with the crowd's plan once they're all in place, and with null
 * while they aren't. Returns what stops it.
 */
export function showCrowd(
  canvas: HTMLCanvasElement,
  {
    words,
    looks,
    count,
    still,
    arrived,
  }: {
    words: readonly string[];
    looks: readonly Look[];
    count: number;
    still: boolean;
    arrived: (plan: CrowdPlan | null) => void;
  },
): () => void {
  const c = canvas.getContext("2d")!;
  const drawing = drawings(looks);
  let frame = 0;
  /** How long the crowd has walked, kept when the canvas changes size, and when it was last drawn walking. */
  let ms = still ? ARRIVED : 0;
  let last: number | undefined;

  function layOut() {
    cancelAnimationFrame(frame);
    const [width, height] = [canvas.clientWidth, canvas.clientHeight];
    if (!width || !height) return;
    const dots = Math.min(2, devicePixelRatio);
    canvas.width = width * dots;
    canvas.height = height * dots;
    const set = setWords(words, width, height);
    const plan = planCrowd(count, set, { width, height, looks: looks.length, poses: POSES.length });
    const { scale } = plan;
    arrived(null);
    const paint = () => {
      c.clearRect(0, 0, canvas.width, canvas.height);
      set.outline(c, dots);
      // Those further back are drawn first.
      const seen = plan.students.map((student) => ({ ...student, ...whereAt(student, ms) })).sort((a, b) => a.y - b.y);
      c.setTransform(dots, 0, 0, dots, 0, 0);
      c.fillStyle = "rgb(0 0 0 / 0.22)";
      for (const { x, y } of seen) {
        c.beginPath();
        c.ellipse(x + 14 * scale, y, 30 * scale, 9 * scale, 0, 0, Math.PI * 2);
        c.fill();
      }
      for (const { x, y, look, step, pose } of seen) {
        const { width: wide, height: high } = STUDENT_SIZE;
        c.drawImage(drawing(look, step, pose), x - (wide / 2) * scale, y - FEET * scale, wide * scale, high * scale);
      }
      c.setTransform(1, 0, 0, 1, 0, 0);
      if (ms < ARRIVED) frame = requestAnimationFrame(walk);
      else arrived(plan);
    };
    const walk = (now: number) => {
      ms += now - (last ?? now);
      last = now;
      paint();
    };
    // At once, as giving a canvas its size has just cleared it.
    paint();
  }

  // Told of the canvas's size as it starts watching, and so once the words' font has loaded.
  const watch = new ResizeObserver(layOut);
  let stopped = false;
  void document.fonts.load(`900 100px Lato`, words.join("")).finally(() => {
    if (!stopped) watch.observe(canvas);
  });
  return () => {
    stopped = true;
    watch.disconnect();
    cancelAnimationFrame(frame);
  };
}
