import { beforeEach, expect, it, vi } from "vitest";
import { refreshStaff } from "./refresh-staff";

// revalidatePath needs a Next request; here it only needs to have been asked.
const { revalidatePath } = vi.hoisted(() => ({ revalidatePath: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath }));

beforeEach(() => revalidatePath.mockClear());

it("refreshes every staff page, the sidebar's layout with them", () => {
  refreshStaff();
  expect(revalidatePath.mock.calls).toEqual([["/staff", "layout"]]);
});

it("refreshes the public pages it's given too", () => {
  refreshStaff("/press");
  expect(revalidatePath.mock.calls).toEqual([["/staff", "layout"], ["/press"]]);
});
