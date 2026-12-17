import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import RootLayout from "./layout";

it("is the whole document, the page in its body, with nothing of either site's own", () => {
  const html = renderToStaticMarkup(
    <RootLayout>
      <main>The page</main>
    </RootLayout>,
  );
  expect(html).toMatch(
    /^<html lang="en" data-scroll-behavior="smooth"><head>.*<\/head><body><main>The page<\/main><\/body><\/html>$/,
  );
  expect(html).toContain('href="/fonts/inter-latin-wght-normal.woff2"');
  expect(html).not.toMatch(/PauseAI|marchtofreezeai|Safe AI Alliance/i);
});
