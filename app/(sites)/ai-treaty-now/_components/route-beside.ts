/**
 * Where the march's route `route` is from its page at `pathname`: beside
 * it, so /register at AI Treaty Now's address, where the page is at the
 * top, and under its folder at an address that serves it there, such as a
 * deploy preview's (proxy.ts).
 */
export const routeBeside = (pathname: string, route: string) => `${pathname === "/" ? "" : pathname}/${route}`;
