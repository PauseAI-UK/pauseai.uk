import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { FIXTURE_BODY_LIMIT, FIXTURE_PHONE_ID, whatsAppResponse } from "./whatsapp";

const at = (path: string) => `/v23.0/${path}`;
const json = async (response: Response | undefined) => (await response!.json()) as Record<string, unknown>;

let outbox: string;
beforeEach(() => {
  outbox = mkdtempSync(join(tmpdir(), "whatsapp-outbox-"));
  vi.stubEnv("OUTBOX_DIR", outbox);
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(outbox, { recursive: true, force: true });
});

/** The words of each file in the outbox, oldest first. */
const written = () =>
  readdirSync(outbox)
    .sort()
    .map((file) => readFileSync(join(outbox, file), "utf8"));

/** A template sent to `to`, with Jane's first name, as sendTemplate sends it. */
const templateSend = (to: string) =>
  JSON.stringify({
    to,
    type: "template",
    template: {
      name: "march_day_1",
      components: [{ type: "body", parameters: [{ type: "text", parameter_name: "first_name", text: "Jane" }] }],
    },
  });

it("gives our one number, at the lowest messaging limit", async () => {
  expect(await json(whatsAppResponse(at("fixture-account/phone_numbers")))).toEqual({
    data: [{ id: FIXTURE_PHONE_ID, display_phone_number: "+44 7700 900000" }],
  });
  expect(await json(whatsAppResponse(at(FIXTURE_PHONE_ID)))).toEqual({
    id: FIXTURE_PHONE_ID,
    whatsapp_business_manager_messaging_limit: "TIER_250",
  });
});

it("takes each send, the same send with the same ID every time", async () => {
  const send = (to: string) =>
    whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), { method: "POST", body: templateSend(to) });
  const first = await json(send("447700900001"));
  expect(first).toMatchObject({ messages: [{ id: expect.stringMatching(/^wamid\.fixture-\w{16}$/) }] });
  expect(await json(send("447700900001"))).toEqual(first);
  expect(await json(send("447700900002"))).not.toEqual(first);
  // A send from a number that isn't ours, or not a send, isn't known.
  expect(whatsAppResponse(at("other/messages"), { method: "POST", body: "{}" })).toBeUndefined();
  expect(whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`))).toBeUndefined();
});

it("writes each send to the outbox: a template with its fields, words of our own, or an emoji on their message", () => {
  whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), { method: "POST", body: templateSend("447700900001") });
  whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), {
    method: "POST",
    body: JSON.stringify({ to: "447700900001", type: "text", text: { body: "Thanks, see you there" } }),
  });
  whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), {
    method: "POST",
    body: JSON.stringify({
      to: "447700900001",
      type: "template",
      template: {
        name: "march_day_2",
        components: [
          {
            type: "header",
            parameters: [
              {
                type: "location",
                location: { latitude: "51.5005", longitude: "-0.1268", name: "Parliament Square", address: "London" },
              },
            ],
          },
        ],
      },
    }),
  });
  whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), {
    method: "POST",
    body: JSON.stringify({
      to: "447700900001",
      type: "template",
      template: {
        name: "march_day_3",
        components: [
          {
            type: "header",
            parameters: [{ type: "image", image: { link: "https://pauseai.uk/api/text-pictures/1" } }],
          },
        ],
      },
    }),
  });
  for (const emoji of ["👍", ""]) {
    whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), {
      method: "POST",
      body: JSON.stringify({ to: "447700900001", type: "reaction", reaction: { message_id: "wamid.theirs", emoji } }),
    });
  }
  expect(readdirSync(outbox).every((file) => file.endsWith(".txt"))).toBe(true);
  expect(written()).toEqual([
    "WhatsApp text from +44 7700 900000 to +447700900001\nTemplate: march_day_1\n  first_name: Jane\n",
    "WhatsApp text from +44 7700 900000 to +447700900001\n\nThanks, see you there\n",
    "WhatsApp text from +44 7700 900000 to +447700900001\nTemplate: march_day_2\nPlace: Parliament Square (51.5005, -0.1268)\nAddress: London\n",
    "WhatsApp text from +44 7700 900000 to +447700900001\nTemplate: march_day_3\nPicture: https://pauseai.uk/api/text-pictures/1\n",
    "WhatsApp reaction from +44 7700 900000 to +447700900001\n\n👍 on wamid.theirs\n",
    "WhatsApp reaction from +44 7700 900000 to +447700900001\n\nOurs taken away from wamid.theirs\n",
  ]);
});

it("takes a picture uploaded for a template's approval, a session and then the file, giving its handle", async () => {
  expect(await json(whatsAppResponse(at("fixture-app/uploads"), { method: "POST" }))).toEqual({
    id: "upload:fixture-session",
  });
  expect(await json(whatsAppResponse(at("upload:fixture-session"), { method: "POST", body: "bytes" }))).toEqual({
    h: "4::fixture-handle",
  });
  // Not an upload, nor a session it gave.
  expect(whatsAppResponse(at("fixture-app/uploads"))).toBeUndefined();
  expect(whatsAppResponse(at("upload:fixture-session"))).toBeUndefined();
  expect(written()).toEqual([]);
});

it("writes to tmp/outbox in the dev server, and nowhere in the tests without an outbox", () => {
  vi.stubEnv("OUTBOX_DIR", "");
  whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), { method: "POST", body: templateSend("447700900001") });
  expect(console.info).not.toHaveBeenCalled();
  vi.stubEnv("NODE_ENV", "development");
  const cwd = process.cwd();
  process.chdir(outbox);
  try {
    whatsAppResponse(at(`${FIXTURE_PHONE_ID}/messages`), { method: "POST", body: templateSend("447700900001") });
  } finally {
    process.chdir(cwd);
  }
  expect(readdirSync(join(outbox, "tmp/outbox"))).toHaveLength(1);
});

it("takes templates for approval, writing each to the outbox, deletes them, and lists none", async () => {
  const made = await json(
    whatsAppResponse(at("fixture-account/message_templates"), {
      method: "POST",
      body: JSON.stringify({
        name: "march_day_1",
        components: [
          { type: "BODY", text: "Hi {{first_name}}, the march is on Saturday." },
          { type: "FOOTER", text: "Reply STOP to stop event texts" },
        ],
      }),
    }),
  );
  expect(made).toMatchObject({
    id: expect.stringMatching(/^fixture-template-/),
    status: "PENDING",
    category: "MARKETING",
  });
  expect(written()).toEqual([
    "WhatsApp template sent for approval: march_day_1\n\nHi {{first_name}}, the march is on Saturday.\n\nReply STOP to stop event texts\n",
  ]);
  whatsAppResponse(at("fixture-account/message_templates"), {
    method: "POST",
    body: JSON.stringify({
      name: "march_day_2",
      components: [
        { type: "HEADER", format: "LOCATION" },
        { type: "BODY", text: "We meet here." },
        { type: "FOOTER", text: "Reply STOP" },
        { type: "BUTTONS", buttons: [{ type: "QUICK_REPLY", text: "I'm coming" }] },
      ],
    }),
  });
  expect(written()[1]).toBe(
    "WhatsApp template sent for approval: march_day_2\n\n[A place, its map given with each send]\n\nWe meet here.\n\nReply STOP\n\n[I'm coming]\n",
  );
  whatsAppResponse(at("fixture-account/message_templates"), {
    method: "POST",
    body: JSON.stringify({
      name: "march_day_3",
      components: [
        { type: "HEADER", format: "IMAGE", example: { header_handle: ["4::fixture-handle"] } },
        { type: "BODY", text: "Our banner." },
        { type: "FOOTER", text: "Reply STOP" },
        {
          type: "BUTTONS",
          buttons: [
            { type: "QUICK_REPLY", text: "I'm coming" },
            { type: "URL", text: "Read more", url: "https://pauseai.uk/march" },
          ],
        },
      ],
    }),
  });
  expect(written()[2]).toBe(
    "WhatsApp template sent for approval: march_day_3\n\n[A picture, given with each send]\n\nOur banner.\n\nReply STOP\n\n[I'm coming]\n[Read more → https://pauseai.uk/march]\n",
  );
  expect(await json(whatsAppResponse(at("fixture-account/message_templates"), { method: "DELETE" }))).toEqual({
    success: true,
  });
  expect(await json(whatsAppResponse(at("fixture-account/message_templates")))).toEqual({ data: [] });
});

it("refuses a template whose words are too long, as Meta does", async () => {
  const refused = whatsAppResponse(at("fixture-account/message_templates"), {
    method: "POST",
    body: JSON.stringify({
      name: "long_1",
      components: [
        { type: "BODY", text: "a".repeat(FIXTURE_BODY_LIMIT + 1) },
        { type: "FOOTER", text: "Reply STOP to stop event texts" },
      ],
    }),
  })!;
  expect(refused.status).toBe(400);
  expect(await refused.json()).toMatchObject({
    error: { message: "Invalid parameter", error_user_title: "Message too long" },
  });
});

it("knows nothing else", () => {
  expect(whatsAppResponse(at("fixture-account/subscribed_apps"))).toBeUndefined();
});

it("names the storyboard flow's database a send came from, as its fake is given it", () => {
  whatsAppResponse(
    at(`${FIXTURE_PHONE_ID}/messages`),
    { method: "POST", body: templateSend("447700900001") },
    "pauseai_sb_abc_123",
  );
  expect(written()[0]).toMatch(/^Storyboard flow: pauseai_sb_abc_123\nWhatsApp text from /);
});
