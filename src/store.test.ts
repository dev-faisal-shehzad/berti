import assert from "node:assert/strict";
import { existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { openStore, type Store } from "./store.js";

function fresh(): { dir: string; store: Store } {
  const dir = mkdtempSync(join(tmpdir(), "berto-store-"));
  const store = openStore(dir);
  assert.ok(store, "the store should open");
  return { dir, store };
}

test("saves log lines in runner.db and lists the newest first", () => {
  const { dir, store } = fresh();
  store.add("info", "Starting", new Date("2026-12-03T10:00:00Z"));
  store.add("warn", "Connection lost (timeout). Reconnecting in 2s.", new Date("2026-12-03T10:01:00Z"));
  store.add("info", "● Connected. Waiting for work.", new Date("2026-12-03T10:02:00Z"));

  assert.ok(existsSync(join(dir, "runner.db")));
  if (process.platform !== "win32") assert.equal(statSync(join(dir, "runner.db")).mode & 0o777, 0o600);
  const { lines, more } = store.list({ limit: 2 });
  assert.deepEqual(
    lines.map((l) => l.message),
    ["● Connected. Waiting for work.", "Connection lost (timeout). Reconnecting in 2s."],
  );
  assert.equal(lines[0]?.at, "2026-12-03T10:02:00.000Z");
  assert.equal(more, true);
  store.close();
});

test("pages back with beforeId and forward with afterId", () => {
  const { store } = fresh();
  for (let i = 1; i <= 5; i++) store.add("info", `line ${i}`);
  const first = store.list({ limit: 2 });
  const older = store.list({ limit: 2, beforeId: first.lines[1]?.id });
  assert.deepEqual(
    older.lines.map((l) => l.message),
    ["line 3", "line 2"],
  );
  const newer = store.list({ afterId: older.lines[0]?.id });
  assert.deepEqual(
    newer.lines.map((l) => l.message),
    ["line 5", "line 4"],
  );
  store.close();
});

test("filters by level, words and a time range", () => {
  const { store } = fresh();
  store.add("info", "Starting", new Date("2026-12-02T23:00:00Z"));
  store.add("warn", "Paused by Berto (you are blocked)", new Date("2026-12-03T09:00:00Z"));
  store.add("error", "Berto refused 100% of tries", new Date("2026-12-03T10:00:00Z"));

  assert.deepEqual(
    store.list({ levels: ["warn", "error"] }).lines.map((l) => l.level),
    ["error", "warn"],
  );
  assert.deepEqual(
    store.list({ q: "paused" }).lines.map((l) => l.message),
    ["Paused by Berto (you are blocked)"],
  );
  assert.equal(store.list({ q: "100%" }).lines.length, 1, "% is matched literally");
  assert.equal(store.list({ q: "1_0" }).lines.length, 0, "_ is matched literally");
  assert.deepEqual(
    store.list({ from: "2026-12-03T00:00:00Z", to: "2026-12-03T09:30:00Z" }).lines.map((l) => l.message),
    ["Paused by Berto (you are blocked)"],
  );
  store.close();
});

test("pages by number: offset plus the total that matches the filters", () => {
  const { store } = fresh();
  for (let i = 1; i <= 7; i++) store.add(i % 2 ? "info" : "warn", `line ${i}`);
  const page2 = store.list({ limit: 3, offset: 3 });
  assert.deepEqual(
    page2.lines.map((l) => l.message),
    ["line 4", "line 3", "line 2"],
  );
  assert.equal(page2.total, 7);
  assert.equal(page2.more, true);
  assert.equal(store.list({ levels: ["warn"], limit: 2 }).total, 3);
  store.close();
});

test("prune keeps 30 days and at most the line cap", () => {
  const { store } = fresh();
  const now = new Date("2026-12-03T12:00:00Z");
  store.add("info", "too old", new Date("2026-11-01T12:00:00Z"));
  for (let i = 1; i <= 5; i++) store.add("info", `recent ${i}`, now);
  store.prune(now, 3);
  assert.deepEqual(
    store.list({}).lines.map((l) => l.message),
    ["recent 5", "recent 4", "recent 3"],
  );
  store.close();
});

test("finds the newest line starting with any of the given words", () => {
  const { store } = fresh();
  store.add("info", "● Connected. Waiting for work.");
  store.add("warn", "Paused by Berto (you are blocked).");
  store.add("info", "Took ticket BERTO-12");
  assert.equal(store.lastStartingWith(["● Connected", "Paused"])?.message, "Paused by Berto (you are blocked).");
  assert.equal(store.lastStartingWith(["Nothing like this"]), null);
  store.close();
});

test("counts lines per level for the page's filters", () => {
  const { store } = fresh();
  store.add("info", "a");
  store.add("info", "b");
  store.add("warn", "c");
  assert.deepEqual(store.counts(), { info: 2, warn: 1, error: 0 });
  store.close();
});
