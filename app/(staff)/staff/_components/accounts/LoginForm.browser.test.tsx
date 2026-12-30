import { staffHref } from "@/lib/staff-links";
import { describe, expect, it } from "vitest";
import { render } from "vitest-browser-react";
import { page } from "vitest/browser";
import LoginForm from "./LoginForm";
import { accountsCopy } from "./copy";

/** PauseAI UK's staff domains. */
const UK = ["pauseai.uk"];

describe("LoginForm", () => {
  it("is the button to Google, on its own at first, with the box to stay signed in", async () => {
    await render(<LoginForm domains={UK} />);
    await expect.element(page.getByText("Sign in with your pauseai.uk Google account.")).toBeVisible();
    await expect.element(page.getByRole("button", { name: accountsCopy.login.button })).toBeVisible();
    expect(document.querySelector("form")!.getAttribute("action")).toBe("/staff/api/google/start");
    await expect.element(page.getByRole("checkbox", { name: accountsCopy.login.keep })).not.toBeChecked();
    await expect.element(page.getByText(accountsCopy.login.failed)).not.toBeInTheDocument();
    await expect.element(page.getByText(accountsCopy.login.other(UK))).not.toBeInTheDocument();
    await expect.element(page.getByRole("status")).not.toBeInTheDocument();
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    expect(document.querySelector('input[name="next"]')).toBeNull();
  });

  it("passes on the page to go to once logged in", async () => {
    await render(<LoginForm domains={UK} next={staffHref.campaign("letters")} />);
    expect(document.querySelector<HTMLInputElement>('input[name="next"]')!.value).toBe(staffHref.campaign("letters"));
  });

  it("on a local build, takes an address to print a link for, and says once it's printed", async () => {
    await render(<LoginForm domains={UK} local printed="1" />);
    await expect
      .element(
        page.getByText(
          "This is a local build, so Google can't sign you in here. Type your pauseai.uk address and a link to sign in appears in the dev server's terminal.",
        ),
      )
      .toBeVisible();
    await expect.element(page.getByRole("textbox", { name: accountsCopy.login.local.emailLabel })).toBeVisible();
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(
        "If that's a pauseai.uk address, the link to sign in is in the dev server's terminal. Open it in this browser.",
      );
    await expect.element(page.getByRole("button", { name: accountsCopy.login.local.button })).toBeVisible();
    const form = document.querySelector("form")!;
    expect([form.getAttribute("method"), form.getAttribute("action")]).toEqual(["post", "/staff/api/local-login"]);
  });

  it("says why the last try didn't work", async () => {
    await render(<LoginForm domains={UK} failed="1" other="1" />);
    await expect.element(page.getByText(accountsCopy.login.failed)).toBeVisible();
    await expect
      .element(page.getByText("Only pauseai.uk accounts can sign in. Choose your pauseai.uk account on Google's page."))
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: accountsCopy.login.button })).toBeVisible();
  });
});
