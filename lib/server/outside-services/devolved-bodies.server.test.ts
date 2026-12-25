import { expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { server } from "@/tests/fixtures/msw";
import { BODY_DEFINITIONS } from "@/lib/politicians/bodies";
import { devolvedBodyAnswer } from "./devolved-bodies.server";
import { OutsideFailure } from "./outside-failure.server";

const [NI_MEMBERS] = BODY_DEFINITIONS["ni-assembly"].lists;
const [SENEDD_MEMBERS] = BODY_DEFINITIONS.senedd.lists;

it("gives what a body answers, JSON as it parses or XML as its text", async () => {
  expect(await devolvedBodyAnswer("ni-assembly", NI_MEMBERS)).toHaveProperty("AllMembersList");
  expect(await devolvedBodyAnswer("senedd", SENEDD_MEMBERS)).toContain("Gwen Example");
});

it("asks for each in the type it's written in", async () => {
  const accepted: (string | null)[] = [];
  server.use(
    http.get(NI_MEMBERS.url, ({ request }) => {
      accepted.push(request.headers.get("accept"));
      return undefined;
    }),
    http.get(SENEDD_MEMBERS.url, ({ request }) => {
      accepted.push(request.headers.get("accept"));
      return undefined;
    }),
  );
  await devolvedBodyAnswer("ni-assembly", NI_MEMBERS);
  await devolvedBodyAnswer("senedd", SENEDD_MEMBERS);
  expect(accepted).toEqual(["application/json", "text/xml"]);
});

it("asks the Senedd with a User-Agent of our own, as it refuses curl's", async () => {
  let agent: string | null = null;
  server.use(
    http.get(SENEDD_MEMBERS.url, ({ request }) => {
      agent = request.headers.get("user-agent");
      return undefined;
    }),
  );
  await devolvedBodyAnswer("senedd", SENEDD_MEMBERS);
  expect(agent).toBe("PauseAI UK (https://pauseai.uk)");
});

it("fails when a body refuses", async () => {
  server.use(http.get(SENEDD_MEMBERS.url, () => new HttpResponse("Forbidden", { status: 403 })));
  await expect(devolvedBodyAnswer("senedd", SENEDD_MEMBERS)).rejects.toThrow(
    "The Senedd answered 403 for https://business.senedd.wales",
  );
});

it("fails as the body's for a page of HTML in place of its JSON, even with a 200", async () => {
  server.use(http.get(NI_MEMBERS.url, () => HttpResponse.html("<html><body>Down for maintenance</body></html>")));
  const failed = await devolvedBodyAnswer("ni-assembly", NI_MEMBERS).catch((error: unknown) => error);
  expect(failed).toBeInstanceOf(OutsideFailure);
  expect(failed).toMatchObject({ service: "ni-assembly", kind: "unreadable", status: 200 });
});
