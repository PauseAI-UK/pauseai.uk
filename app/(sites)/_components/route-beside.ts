/**
 * Where a page's route `route` is from the page at `pathname`: beside it,
 * so /register at March to Freeze AI's address, where its march's page is at
 * the top, and under its folder at an address that serves it there, such
 * as a deploy preview's (proxy.ts).
 */
export const routeBeside = (pathname: string, route: string) => `${pathname === "/" ? "" : pathname}/${route}`;
