// Setup for the "browser" Vitest project.
import { afterEach, beforeEach, vi } from "vitest";
import "../styles/tokens.css";
import "../styles/base.css";
import { FIXTURE_NOW } from "@/lib/server/fixtures/fixture-env.mjs";
import { navigation } from "./browser/navigation";
import { takeReported } from "./browser/reported";

// Every test starts at the storyboard's moment, so what a component works
// out from today, such as the week a date picker opens on, is the same on
// whatever day the test runs. The clock still moves on, for code that
// measures how long something took. A test that needs another moment fakes
// its own, and one that fakes other timers fakes Date too if it reads today.
beforeEach(() => {
  vi.useFakeTimers({ now: new Date(FIXTURE_NOW), toFake: ["Date"], shouldAdvanceTime: true });
});
afterEach(() => {
  vi.useRealTimers();
});

// next/navigation needs Next's app router, which isn't there in a component
// test. usePathname, useSearchParams and useRouter use tests/browser/navigation.ts instead.
// Telling a Server Action the site no longer has is Next's own.
vi.mock("next/navigation", async () => ({
  unstable_isUnrecognizedActionError: (await import("next/dist/client/components/unrecognized-action-error"))
    .unstable_isUnrecognizedActionError,
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
  useRouter: () => ({
    push: (url: string) => navigation.pushed.push(url),
    replace: (url: string) => navigation.replaced.push(url),
    refresh: () => navigation.refreshes++,
  }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));

// What a component would tell the site of fails the test it's in, as an
// uncaught error would. useSave and useFormResult catch what an action
// throws so the form can say it failed, and an expect() inside a test's
// stand-in action throws into that same catch: without this, the test
// carries on and passes. A test of a failure takes what it expects
// (tests/browser/reported.ts).
vi.mock("@/lib/browser-errors", async (original) => ({
  ...(await original<typeof import("@/lib/browser-errors")>()),
  reportBrowserError: (await import("./browser/reported")).report,
}));

afterEach(() => {
  const thrown = takeReported();
  if (thrown.length > 0) {
    throw new Error("The component told the site of an error, which the test didn't take with takeReported()", {
      cause: thrown[0],
    });
  }
});

// Each test file runs in an iframe of one page, alongside others, and the
// iframes share the page's sessionStorage: one file's draft would turn up
// in another's. So each file's keys get a prefix of its own, and clear()
// clears only its own. Every call goes through Storage.prototype as it's
// made, so a test that spies on Storage.prototype still catches it.
const storage = window.sessionStorage;
const prefix = `${crypto.randomUUID()}:`;
const ownKeys = () =>
  Object.keys(storage)
    .filter((key) => key.startsWith(prefix))
    .map((key) => key.slice(prefix.length));
const ownStorage = {
  getItem: (key: string) => Storage.prototype.getItem.call(storage, prefix + key),
  setItem: (key: string, value: string) => Storage.prototype.setItem.call(storage, prefix + key, value),
  removeItem: (key: string) => Storage.prototype.removeItem.call(storage, prefix + key),
  clear: () => ownKeys().forEach((key) => Storage.prototype.removeItem.call(storage, prefix + key)),
  key: (index: number) => ownKeys()[index] ?? null,
  get length() {
    return ownKeys().length;
  },
};
Object.defineProperty(window, "sessionStorage", { value: ownStorage, configurable: true });

// The staff layout's box that says whether the sidebar is folded
// (app/(staff)/layout.tsx), open, for its fold button: on <body> here.
document.body.dataset.staffNav = "open";

afterEach(() => {
  document.body.dataset.staffNav = "open";
  navigation.pathname = "/";
  navigation.search = "";
  navigation.pushed = [];
  navigation.replaced = [];
  navigation.refreshes = 0;
  document.body.removeAttribute("data-no-analytics");
  document.body.className = "";
});
