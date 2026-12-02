// What a tip (components/ui/Bubble's Tip) says of an element, for the
// browser tests: the words it's described by, and the nearest element that
// has one, from words inside it.

/** The words that describe `element`: its tip's, or none. */
export function tipOf(element: Element): string | undefined {
  const id = element.getAttribute("aria-describedby");
  return (id && document.getElementById(id)?.textContent) || undefined;
}

/** The element with a tip nearest around `inside`, such as a mark around its words. */
export function tipped(inside: Element): Element {
  return inside.closest("[aria-describedby]")!;
}
