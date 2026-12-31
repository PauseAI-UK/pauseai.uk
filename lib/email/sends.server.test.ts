import { expect, it } from "vitest";
import { query } from "@/lib/server/db.server";
import { addRow, describeWithDatabase, useTestDatabase } from "@/tests/database";
import { addSendEvent, keepTextSend, textSendBy } from "./sends.server";

describeWithDatabase("the send log's texts", () => {
  useTestDatabase();

  it("keeps a text's send with the message it sent, sent with WhatsApp's ID or failed without, and finds it by that ID", async () => {
    const person = await addRow("waiting_room", {
      number: "+447700900123",
      profile_name: "Jane",
      asked_at: "2026-12-01",
    });
    const { id: message } = await addRow("waiting_room_messages", { person_id: person.id, ours: true, body: "Hi" });
    const sent = await keepTextSend({
      purpose: "waiting-room",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: "wamid.1",
      of: { kind: "waiting-room", id: message },
    });
    await keepTextSend({
      purpose: "broadcast-answer",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: null,
      of: null,
    });
    expect(
      await query(
        "SELECT purpose, provider, went_as, from_address, address, outcome, message_id FROM sends ORDER BY id",
      ),
    ).toEqual([
      {
        purpose: "waiting-room",
        provider: "whatsapp",
        went_as: "whatsapp",
        from_address: "+447700900000",
        address: "+447700900123",
        outcome: "sent",
        message_id: "wamid.1",
      },
      {
        purpose: "broadcast-answer",
        provider: "whatsapp",
        went_as: "whatsapp",
        from_address: "+447700900000",
        address: "+447700900123",
        outcome: "failed",
        message_id: null,
      },
    ]);
    expect(await textSendBy("wamid.1")).toEqual({ id: sent, of: { kind: "waiting-room", id: message } });
    expect(await textSendBy("wamid.unknown")).toBeUndefined();
  });

  it("finds a text that sent no message of ours as having none", async () => {
    const id = await keepTextSend({
      purpose: "broadcast-answer",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: "wamid.2",
      of: null,
    });
    expect(await textSendBy("wamid.2")).toEqual({ id, of: null });
  });

  it("keeps each kind of event on a send once, as a provider may say it twice", async () => {
    const id = await keepTextSend({
      purpose: "broadcast-answer",
      provider: "whatsapp",
      from: "+447700900000",
      to: "+447700900123",
      messageId: "wamid.3",
      of: null,
    });
    const at = new Date("2026-12-01T10:00:00Z");
    await addSendEvent(id, "delivered", at);
    await addSendEvent(id, "delivered", at);
    await addSendEvent(id, "failed", at, { code: 131047 });
    await addSendEvent(id, "failed", at, { code: 131026 });
    expect(await query("SELECT kind, details FROM send_events ORDER BY id")).toEqual([
      { kind: "delivered", details: {} },
      { kind: "failed", details: { code: 131047 } },
    ]);
  });
});
