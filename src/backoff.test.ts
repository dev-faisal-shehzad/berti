import assert from "node:assert/strict";
import { test } from "node:test";
import { Backoff } from "./backoff.js";

test("backoff stays within 1–60 s with ±20% jitter", () => {
  const b = new Backoff();
  const waits = Array.from({ length: 20 }, () => b.next());
  for (const w of waits) assert.ok(w >= 800 && w <= 72_000, `wait ${w} out of range`);
  const [first] = waits;
  const last = waits.at(-1);
  assert.ok(first !== undefined && first <= 1200, `first wait ${first}`);
  assert.ok(last !== undefined && last >= 48_000, `late wait ${last}`);
  b.reset();
  assert.ok(b.next() <= 1200);
});
