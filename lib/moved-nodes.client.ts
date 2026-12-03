import "client-only";

/**
 * Lets React carry on when something outside the site has moved its nodes.
 * A browser extension may wrap a page's `<main>` in a div of its own, and
 * Google Translate swaps text for `<font>` elements. React still takes each
 * node to be where it put it, so the DOM throws when React removes the
 * node, or puts another before it, and the page stops changing: a link
 * followed leaves the old page there.
 *
 * So a node is removed from wherever it is now, and a node put before one
 * that's moved goes beside it, or at the end if it's gone. React's own
 * nodes are where it put them, so these are only reached on a moved node.
 * It's React's advice (https://github.com/facebook/react/issues/11538).
 */
export function tolerateMovedNodes(): void {
  const removeChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode === this) return removeChild.call(this, child) as T;
    child.parentNode?.removeChild(child);
    return child;
  };

  const insertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, node: T, before: Node | null): T {
    if (!before || before.parentNode === this) return insertBefore.call(this, node, before) as T;
    if (before.parentNode) return insertBefore.call(before.parentNode, node, before) as T;
    return this.appendChild(node);
  };
}
