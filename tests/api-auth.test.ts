import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { authorizeRelay, relayAuthError } from "../lib/api-auth.ts";

const originalSecret = process.env.RELAYER_API_SECRET;

afterEach(() => {
  if (originalSecret === undefined) delete process.env.RELAYER_API_SECRET;
  else process.env.RELAYER_API_SECRET = originalSecret;
});

test("relay is disabled when no secret is configured", () => {
  delete process.env.RELAYER_API_SECRET;
  assert.equal(authorizeRelay(new Request("https://example.test")), false);
  assert.deepEqual(relayAuthError(), { error: "Relay API is disabled", status: 503 });
});

test("relay rejects missing and incorrect bearer tokens", () => {
  process.env.RELAYER_API_SECRET = "correct-horse-battery-staple";
  assert.equal(authorizeRelay(new Request("https://example.test")), false);
  assert.equal(
    authorizeRelay(new Request("https://example.test", { headers: { authorization: "Bearer wrong" } })),
    false
  );
});

test("relay accepts the exact configured bearer token", () => {
  process.env.RELAYER_API_SECRET = "correct-horse-battery-staple";
  const request = new Request("https://example.test", {
    headers: { authorization: "Bearer correct-horse-battery-staple" }
  });
  assert.equal(authorizeRelay(request), true);
});
