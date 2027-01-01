import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { OPEN_LETTERS } from "@/lib/content/pauseai-uk/open-letters";
import { openLetterCopy as copy } from "@/lib/content/pauseai-uk/open-letters/copy";
import { askToSign } from "@/lib/open-letters/records.server";
import { describeWithDatabase, useTestDatabase } from "@/tests/database";
import { notifications } from "@/tests/notifications";
import { letterMetadata, letterPage, signMetadata, signPage } from "./letter-pages";

// A page waits for its request with connection(), which throws outside one.
vi.mock("next/server", async (importActual) => ({
  ...(await importActual<typeof import("next/server")>()),
  connection: () => Promise.resolve(),
}));

it("gives a letter's page its own address, and keeps its signing links out of search engines", () => {
  expect(letterMetadata("oxford")).toMatchObject({ alternates: { canonical: "/oxford/open-letter" } });
  expect(signMetadata("oxford")).toEqual({ title: copy.meta.title("Oxford"), robots: { index: false } });
});

describeWithDatabase("a letter's pages", () => {
  useTestDatabase();

  it("show the letter named, and thank someone who has just signed", async () => {
    const page = await letterPage("oxford", { searchParams: Promise.resolve({}) });
    expect(page.props).toMatchObject({ name: "oxford", signatures: { count: 0, named: [] }, justSigned: false });
    const signed = await letterPage("oxford", { searchParams: Promise.resolve({ signed: "1" }) });
    expect(signed.props.justSigned).toBe(true);
  });

  it("confirm a signature by a link to that letter alone", async () => {
    const sent = await notifications();
    await askToSign(OPEN_LETTERS.oxford, {
      name: "Jane Smith",
      email: "jane.smith@balliol.ox.ac.uk",
      college: "Balliol",
      role: "undergraduate",
      showName: false,
      consent: false,
      utmSource: "",
      turnstileToken: "",
    });
    const token = /\/oxford\/open-letter\/sign\/([\w-]+)/.exec(sent[0].TextBody)![1];
    const params = Promise.resolve({ token });
    expect(renderToStaticMarkup(await signPage("oxford", { params }))).toContain(copy.confirm.button);
    expect(renderToStaticMarkup(await signPage("cambridge", { params }))).toContain(copy.expired);
  });
});
