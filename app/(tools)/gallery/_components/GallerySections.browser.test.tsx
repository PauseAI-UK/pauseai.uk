import { useEffect } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import { navigation } from "@/tests/browser/navigation";
import GallerySections from "./GallerySections";

afterEach(() => {
  navigation.search = "";
});

/** A section that counts in `mounts` each time it's put on the page. */
function Counted({ name, mounts }: { name: string; mounts: string[] }) {
  useEffect(() => {
    mounts.push(name);
  }, [name, mounts]);
  return <p>{name}</p>;
}

describe("GallerySections", () => {
  it("shows every section, then the one ?only= picks, put on the page afresh, as if it were alone", async () => {
    const mounts: string[] = [];
    const sections = ["a", "b"].map((id) => ({ id, section: <Counted name={id} mounts={mounts} /> }));
    const { rerender } = await render(<GallerySections sections={sections} />);
    await expect.element(page.getByText("b")).toBeInTheDocument();
    expect(mounts).toEqual(["a", "b"]);
    navigation.search = "?only=a";
    await rerender(<GallerySections sections={sections} />);
    await expect.element(page.getByText("b")).not.toBeInTheDocument();
    expect(mounts).toEqual(["a", "b", "a"]);
  });
});
