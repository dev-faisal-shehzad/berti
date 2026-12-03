import assert from "node:assert/strict";
import { test } from "node:test";
import { machineId } from "./machine.js";

test("machineId is a stable hex SHA-256", () => {
  const first = machineId();
  assert.match(first, /^[0-9a-f]{64}$/);
  assert.equal(machineId(), first);
});
