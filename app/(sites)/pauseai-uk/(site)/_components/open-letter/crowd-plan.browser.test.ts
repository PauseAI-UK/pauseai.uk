import { expect, it } from "vitest";
import { ARRIVED, MOST, planCrowd, signatureAt, whereAt } from "./crowd-plan";

const BOX = { width: 800, height: 400, looks: 4, poses: 9 };
/** Words that fill the box's left half. */
const words = { inside: (x: number) => x < 400, area: 400 * 400 };

it("gives each signature a student in the words, the same every time", () => {
  const plan = planCrowd(600, words, BOX);
  expect(plan.students).toHaveLength(600);
  expect(plan.students.every(({ to }) => to.x < 400)).toBe(true);
  expect(planCrowd(600, words, BOX)).toEqual(plan);
});

it("leaves the rest standing as someone more signs, and draws no more than it can", () => {
  const places = (count: number) => planCrowd(count, words, BOX).students.map(({ to }) => to);
  expect(places(11).slice(0, 10)).toEqual(places(10));
  expect(places(MOST + 5)).toHaveLength(MOST);
});

it("has no one to place where the words cover nothing", () => {
  expect(planCrowd(5, { inside: () => false, area: 0 }, BOX)).toEqual({ students: [], scale: 0 });
});

it("walks a student to their place, facing the way they go, then stands them there", () => {
  const student = { from: { x: 0, y: 10 }, to: { x: 100, y: 10 }, wait: 100, walk: 1000, look: 0, pose: 0 };
  expect(whereAt(student, 0)).toEqual({ x: 0, y: 10, step: { n: 0, way: 2 } });
  expect(whereAt(student, 600)).toMatchObject({ x: 50, y: 10 });
  expect(whereAt(student, ARRIVED)).toEqual({ x: 100, y: 10, step: null });
});

it("finds the student pointed at, and none far from them all", () => {
  const plan = planCrowd(1, words, BOX);
  const { to } = plan.students[0];
  expect(signatureAt(plan, { x: to.x, y: to.y - 20 })).toBe(1);
  expect(signatureAt(plan, { x: 790, y: 5 })).toBeNull();
});
