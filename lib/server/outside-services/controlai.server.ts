import "server-only";
import { extractText } from "unpdf";
import { CONTROLAI_LETTER_PAGE, pdfUrlIn } from "./controlai-letter";
import { CONTROLAI_STATEMENT_PAGE } from "./controlai-statement";
import { OutsideFailure } from "./outside-failure.server";
import { controlaiFake } from "@/lib/server/fixtures/fakes/controlai";
import { OutsideBinding } from "./outside-binding.server";

class ControlAi extends OutsideBinding {
  readonly service = "controlai";
  /** Its site, and where the letter's PDF is kept. */
  readonly hosts = ["controlai.org", "controlai.com"];
  readonly fake = controlaiFake;
  readonly keyFrom = null;
}

const controlai = new ControlAi();

// ControlAI's letter to the PM, read from its page on their site and the
// PDF it links to, and its statement's page. ./controlai-letter.ts reads
// the names out of the letter, ./controlai-statement.ts the links out of
// the statement.

async function fetchOk(url: string): Promise<Response> {
  return controlai.ask(url, { asked: url, cache: "no-store" });
}

/** The statement's page, whose links are its supporters. */
export async function fetchStatement(): Promise<string> {
  return (await fetchOk(CONTROLAI_STATEMENT_PAGE)).text();
}

/** The letter's text, from the PDF the page links to. */
export async function fetchLetter(): Promise<{ pdfUrl: string; text: string }> {
  const html = await (await fetchOk(CONTROLAI_LETTER_PAGE)).text();
  const pdfUrl = pdfUrlIn(html);
  if (!pdfUrl)
    throw new OutsideFailure("controlai", "not-found", { message: `No PDF linked from ${CONTROLAI_LETTER_PAGE}` });
  const pdf = new Uint8Array(await (await fetchOk(pdfUrl)).arrayBuffer());
  const { text } = await extractText(pdf, { mergePages: true });
  return { pdfUrl, text };
}
