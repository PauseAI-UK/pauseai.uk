import { createPublicKey } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LIVE_LOGIN_KEY } from "./live-login-key";

describe("the live site's login key", () => {
  it("is ML-DSA-44, which a quantum computer or a break of the elliptic curves can't forge", () => {
    const key = createPublicKey({ key: Buffer.from(LIVE_LOGIN_KEY, "base64"), format: "der", type: "spki" });
    expect(key.asymmetricKeyType).toBe("ml-dsa-44");
  });
});
