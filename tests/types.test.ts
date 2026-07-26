import assert from "node:assert/strict";
import { test } from "node:test";
import { isAddressLike, shortAddress } from "../lib/types.ts";

test("wallet address validation is strict", () => {
  assert.equal(isAddressLike("0x1234567890123456789012345678901234567890"), true);
  assert.equal(isAddressLike("0x1234"), false);
  assert.equal(isAddressLike("1234567890123456789012345678901234567890"), false);
});

test("wallet addresses are shortened for display", () => {
  assert.equal(shortAddress("0x1234567890123456789012345678901234567890"), "0x1234...7890");
});
