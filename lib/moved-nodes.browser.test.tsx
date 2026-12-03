import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import "@/instrumentation-client";

/** What a browser extension does: puts a node in a div of its own. */
function wrap(node: Element): HTMLElement {
  const wrapper = document.createElement("div");
  node.before(wrapper);
  wrapper.append(node);
  return wrapper;
}

/** What Google Translate does: swaps a text node for its translation in `<font>`. */
function translate(text: Text): HTMLElement {
  const font = document.createElement("font");
  font.textContent = text.data.toUpperCase();
  text.replaceWith(font);
  return font;
}

function firstText(within: Element): Text {
  return document.createTreeWalker(within, NodeFilter.SHOW_TEXT).nextNode() as Text;
}

/** A `<b>`, an `<i>` if asked for, and some text, each a node of its own. */
function Line({ text = "Weekly briefings", italic }: { text?: string; italic?: boolean }) {
  return (
    <p>
      <b />
      {italic && <i />}
      {text}
    </p>
  );
}

describe("nodes moved by something outside the site", () => {
  it("goes to the next page when an extension has moved the page's main", async () => {
    const { container, rerender } = await render(<main key="briefings">Weekly briefings</main>);
    const wrapper = wrap(container.querySelector("main")!);

    await rerender(<main key="briefing">One briefing</main>);

    expect(container.querySelector("main")!.textContent).toBe("One briefing");
    expect(wrapper.childNodes).toHaveLength(0);
  });

  it("takes away text Google Translate has swapped out", async () => {
    const { container, rerender } = await render(<Line />);
    const font = translate(firstText(container));

    await rerender(<Line text="" />);

    expect([...container.querySelector("p")!.childNodes]).toEqual([container.querySelector("b"), font]);
  });

  it("puts a node at the end when given none to go before, as the DOM does", () => {
    const list = document.createElement("ul");
    list.append(document.createElement("li"));
    const last = document.createElement("li");

    list.insertBefore(last, null);

    expect(list.lastChild).toBe(last);
  });

  it("puts a node beside one an extension has moved", async () => {
    const { container, rerender } = await render(
      <div>
        <main key="main" />
      </div>,
    );
    const wrapper = wrap(container.querySelector("main")!);

    await rerender(
      <div>
        <header key="header" />
        <main key="main" />
      </div>,
    );

    expect([...wrapper.children].map((node) => node.tagName)).toEqual(["HEADER", "MAIN"]);
  });

  it("puts a node at the end when Google Translate has swapped out the one it goes before", async () => {
    const { container, rerender } = await render(<Line />);
    const font = translate(firstText(container));

    await rerender(<Line italic />);

    expect([...container.querySelector("p")!.childNodes]).toEqual([
      container.querySelector("b"),
      font,
      container.querySelector("i"),
    ]);
  });
});
