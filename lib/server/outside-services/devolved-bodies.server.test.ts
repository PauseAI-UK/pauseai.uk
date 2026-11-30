import { expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { NI_MEMBERS_URL } from "@/lib/politicians/ni-assembly";
import { SENEDD_MEMBERS_URL } from "@/lib/politicians/senedd";
import { devolvedBodyJson, devolvedBodyXml } from "./devolved-bodies.server";

it("gives what a body answers, as JSON or as XML's text", async () => {
  expect(await devolvedBodyJson("ni-assembly", NI_MEMBERS_URL)).toHaveProperty("AllMembersList");
  expect(await devolvedBodyXml("senedd", SENEDD_MEMBERS_URL)).toContain("Gwen Example");
});

it("asks the Senedd with a User-Agent of our own, as it refuses curl's", async () => {
  let agent: string | null = null;
  server.use(
    http.get(SENEDD_MEMBERS_URL, ({ request }) => {
      agent = request.headers.get("user-agent");
      return undefined;
    }),
  );
  await devolvedBodyXml("senedd", SENEDD_MEMBERS_URL);
  expect(agent).toBe("PauseAI UK (https://pauseai.uk)");
});

it("fails when a body refuses", async () => {
  server.use(http.get(SENEDD_MEMBERS_URL, () => new HttpResponse("Forbidden", { status: 403 })));
  await expect(devolvedBodyXml("senedd", SENEDD_MEMBERS_URL)).rejects.toThrow(
    "The Senedd answered 403 for https://business.senedd.wales",
  );
});
