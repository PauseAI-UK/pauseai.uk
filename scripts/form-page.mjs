// A page to try a public form on, on a served branch (npm run serve), as one
// made-up person after another, for a script in tmp/ to import
// (docs/development.md, "Trying a form as several people"):
//
//   import { answerTo, formPage } from "../scripts/form-page.mjs";
//   const { page, close } = await formPage("http://192.168.0.2:5824/");
//   await page.getByLabel("Email").fill("jane.smith@example.com");
//   const answer = await answerTo(page, () => page.getByRole("button", { name: "Sign up" }).click());
//   console.log(answer.status, answer.body);
//   await close();
//
// Each page has a browser session of its own, so no one is taken for the
// person before. Turnstile is the storyboard's stand-in for it, which passes
// everyone and asks Cloudflare nothing.
import * as playwright from "@playwright/test";
import { fakeTurnstile } from "../tests/storyboard/turnstile-steps.ts";

/** Opens `link` as someone new, in Firefox, or the `browser` named. */
export async function formPage(link, { browser = "firefox" } = {}) {
  const open = await playwright[browser].launch();
  const page = await open.newPage();
  await fakeTurnstile(page);
  await page.goto(link, { timeout: 120_000 });
  return { page, close: () => open.close() };
}

/**
 * Does `press`, which sends a form, and waits for the site's answer to it:
 * its status, the address asked and what it said. So a sign-up that's
 * refused, for a ZIP code the fixture list hasn't, say, is seen to be,
 * rather than taken for one that was lost.
 */
export async function answerTo(page, press) {
  const { origin } = new URL(page.url());
  // The browser posts what the page's security policy would block by itself, form or no form.
  const isAnswer = (url) => url.origin === origin && url.pathname !== "/api/csp-report";
  const [answer] = await Promise.all([
    page.waitForResponse((one) => one.request().method() === "POST" && isAnswer(new URL(one.url()))),
    press(),
  ]);
  // A redirect has no body to read.
  const body = await answer.text().catch(() => "");
  return { status: answer.status(), url: answer.url(), body };
}
