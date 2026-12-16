import hexes from "./constituency-hexes.json";

// The constituencies as hexagons (./constituency-hexes.json): each one's
// column (q) and row (r), by its official name, from Open Innovations' layout
// of the 2024 constituencies, uk-constituencies-2023.hexjson
// (https://github.com/odileeds/hexmaps). Its layout is "odd-r": pointed
// tops, each odd row set half a hexagon right, and r counts up northwards.
// Replace it after the next boundary review, as constituencies.json is.
//
// The layout's licence, which goes with it:
//
// MIT License
//
// Copyright (c) 2017- Open Innovations
//
// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:
//
// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.
//
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

const LAYOUT: Readonly<Record<string, readonly number[]>> = hexes;

/** Every constituency the map draws, by official name, in alphabetical order. */
export const HEXED_CONSTITUENCIES: readonly string[] = Object.keys(LAYOUT);

/** A hexagon's radius, centre to corner, in the map's own units. */
const SIZE = 1;
const WIDTH = Math.sqrt(3) * SIZE;

/** The centre of the hexagon at column `q`, row `r`, with y downwards, as SVG has it. */
export function hexCentre(q: number, r: number): { x: number; y: number } {
  const odd = Math.abs(r) % 2 === 1;
  return { x: q * WIDTH + (odd ? WIDTH / 2 : 0), y: -r * 1.5 * SIZE };
}

/** The hexagon at column `q`, row `r`, as an SVG polygon's points, a hair smaller than its cell, so a gap shows between. */
export function hexPoints(q: number, r: number): string {
  const { x, y } = hexCentre(q, r);
  const radius = SIZE * 0.94;
  return Array.from({ length: 6 }, (_, corner) => {
    const angle = (Math.PI / 180) * (60 * corner - 30);
    return `${(x + radius * Math.cos(angle)).toFixed(3)},${(y + radius * Math.sin(angle)).toFixed(3)}`;
  }).join(" ");
}

/** The whole map: every hexagon, the box round them, and where one constituency's hexagon is. */
export function mapBox() {
  const all = Object.entries(LAYOUT).map(([constituency, [q, r]]) => ({ constituency, q, r }));
  const centres = all.map(({ q, r }) => hexCentre(q, r));
  const xs = centres.map((c) => c.x);
  const ys = centres.map((c) => c.y);
  const x = Math.min(...xs) - WIDTH;
  const y = Math.min(...ys) - 2 * SIZE;
  return {
    hexes: all,
    x,
    y,
    width: Math.max(...xs) + WIDTH - x,
    height: Math.max(...ys) + 2 * SIZE - y,
    /** Where a constituency's hexagon is, its column and row; undefined for a name the map hasn't, such as a test MP's. */
    at: (constituency: string): [number, number] | undefined =>
      Object.hasOwn(LAYOUT, constituency) ? [LAYOUT[constituency][0], LAYOUT[constituency][1]] : undefined,
  };
}

/** The legend's bins of letters, fewest first, each a step darker. */
export const HEX_BINS = ["none", "one", "few", "some", "many"] as const;
export type HexBin = (typeof HEX_BINS)[number];

/** The bin a constituency's letters put it in: none, 1, 2–4, 5–9 or 10 and more. */
export function binOf(letters: number): HexBin {
  if (letters >= 10) return "many";
  if (letters >= 5) return "some";
  if (letters >= 2) return "few";
  return letters === 1 ? "one" : "none";
}
