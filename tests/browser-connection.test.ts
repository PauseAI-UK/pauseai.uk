import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ATTEMPT_MS, browserConnection, patchClient } from "./browser-connection.mts";

const CLIENT = join(process.cwd(), "node_modules/@vitest/browser/dist/client.js");
const vitests = readFileSync(CLIENT, "utf8");

/** A WebSocket that opens and closes when the test says. */
class FakeSocket extends EventTarget {
  static made: FakeSocket[] = [];
  readonly OPEN = 1;
  readyState = 0;
  constructor() {
    super();
    FakeSocket.made.push(this);
  }
  open() {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  close() {
    this.readyState = 3;
    this.dispatchEvent(new Event("close"));
  }
}

let loaded = 0;

/** Loads the client `code` as a page would, and says how its wait for a connection stands. */
async function load(code: string) {
  // A new address each time, as a module is loaded once for each.
  const { client } = await import(
    /* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(`${code}\n// ${loaded++}`).toString("base64")}`
  );
  const wait = { state: "waiting" };
  (client.waitForConnection() as Promise<void>).then(
    () => (wait.state = "connected"),
    (error: unknown) => (wait.state = (error as Error).message),
  );
  return { wait, client };
}

describe("the browser tests' connection to Vitest", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.made = [];
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.stubGlobal("BroadcastChannel", EventTarget);
    vi.stubGlobal("location", { hostname: "localhost", port: "1", protocol: "http:" });
    vi.stubGlobal("window", { __vitest_browser_runner__: { type: "tester", config: {} } });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("is made by the first attempt when that opens", async () => {
    const { wait } = await load(patchClient(vitests));
    FakeSocket.made[0].open();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(wait.state).toBe("connected");
    expect(FakeSocket.made).toHaveLength(1);
  });

  it("is made by the next attempt when the first closes without opening", async () => {
    const { wait } = await load(patchClient(vitests));
    FakeSocket.made[0].close();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(FakeSocket.made).toHaveLength(2);
    expect(wait.state).toBe("waiting");
    FakeSocket.made[1].open();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(wait.state).toBe("connected");
  });

  it("is made by the next attempt when the first neither opens nor closes", async () => {
    const { wait } = await load(patchClient(vitests));
    await vi.advanceTimersByTimeAsync(ATTEMPT_MS + 2_000);
    expect(FakeSocket.made).toHaveLength(2);
    FakeSocket.made[1].open();
    await vi.advanceTimersByTimeAsync(0);
    expect(wait.state).toBe("connected");
  });

  it("is waited for again once an open one closes", async () => {
    const { client } = await load(patchClient(vitests));
    FakeSocket.made[0].open();
    FakeSocket.made[0].close();
    await vi.advanceTimersByTimeAsync(2_000);
    const again = vi.fn();
    client.waitForConnection().then(again);
    await vi.advanceTimersByTimeAsync(0);
    expect(again).not.toHaveBeenCalled();
    FakeSocket.made[1].open();
    await vi.advanceTimersByTimeAsync(0);
    expect(again).toHaveBeenCalled();
  });

  it("still fails after a minute with no attempt opening", async () => {
    const { wait } = await load(patchClient(vitests));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wait.state).toBe("Cannot connect to the server in 60 seconds");
  });

  it("needs the patch: Vitest's own client waits for the first attempt after the next has opened", async () => {
    const { wait } = await load(vitests);
    FakeSocket.made[0].close();
    await vi.advanceTimersByTimeAsync(2_000);
    FakeSocket.made[1].open();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(wait.state, "Vitest has fixed this: delete tests/browser-connection.mts").toBe(
      "Cannot connect to the server in 60 seconds",
    );
  });

  it("patches Vitest's client alone, and says so when it has changed", () => {
    const { transform } = browserConnection() as unknown as {
      transform: (code: string, id: string) => { code: string } | undefined;
    };
    expect(transform(vitests, `${CLIENT}?v=1`)?.code).toBe(patchClient(vitests));
    expect(transform("a()", "/repo/lib/client.js")).toBeUndefined();
    expect(() => patchClient("a()")).toThrow("Vitest's browser client has changed");
  });
});
