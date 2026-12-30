/**
 * Every package the component tests load in the browser, which Vite bundles
 * before the run (vitest.config.mts). One it finds part-way through, it
 * bundles then, which can load a second copy of React into the page or lose
 * track of the test runner, and fails tests nowhere near it.
 * tests/checks/browser-packages.test.ts fails on one that's missing.
 */
export const BROWSER_PACKAGES = [
  "react",
  "react-dom",
  "react-dom/client",
  "react-dom/server",
  "client-only",
  "react/jsx-dev-runtime",
  "next/link",
  "next/form",
  "next/image",
  "next/navigation",
  "next/script",
  "next/dist/client/components/is-next-router-error",
  "next/dist/client/components/not-found",
  "next/dist/client/components/redirect",
  "next/dist/client/components/unrecognized-action-error",
  "vitest-browser-react",
  "d3-geo",
  "topojson-client",
  "pdf-lib",
  "jszip",
  "libphonenumber-js",
  "qrcode-generator",
  "jsqr",
  "rough-notation",
  "@tiptap/react",
  "@tiptap/starter-kit",
  "@tiptap/extension-blockquote",
  "@tiptap/pm/model",
  "@tiptap/pm/state",
  "@tiptap/pm/transform",
  "unpdf",
  "zod",
];
