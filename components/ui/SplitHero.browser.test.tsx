import { expect, it } from "vitest";
import { render } from "vitest-browser-react";
import SplitHero from "./SplitHero";

it("puts its words beside the picture, with a lede if it has one", async () => {
  const { container, rerender } = await render(
    <SplitHero title="Example Group" lede="A sentence." picture={<i>Picture</i>}>
      <b>Join</b>
    </SplitHero>,
  );
  const words = () => container.querySelector("h1")!.parentElement!;
  expect(words().textContent).toBe("Example GroupA sentence.Join");
  expect(words().nextElementSibling!.textContent).toBe("Picture");
  const size = () => parseFloat(getComputedStyle(container.querySelector("h1")!).fontSize);
  const big = size();
  await rerender(
    <SplitHero title="A whole sentence" smallTitle picture={<i>Picture</i>}>
      <b>Sign</b>
    </SplitHero>,
  );
  expect(words().textContent).toBe("A whole sentenceSign");
  expect(size()).toBeLessThan(big);
});
