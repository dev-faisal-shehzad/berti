import assert from "node:assert/strict";
import { existsSync, mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { type KeyringApi, SecretStore } from "./secret.js";

const broken: KeyringApi = {
  set() {
    throw new Error("no keyring");
  },
  get() {
    throw new Error("no keyring");
  },
  delete() {
    throw new Error("no keyring");
  },
};

function memory(): KeyringApi {
  const values = new Map<string, string>();
  return {
    set: (s, a, v) => void values.set(`${s}/${a}`, v),
    get: (s, a) => values.get(`${s}/${a}`) ?? null,
    delete: (s, a) => void values.delete(`${s}/${a}`),
  };
}

test("falls back to a private file when the keyring fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "berto-secret-"));
  const store = new SecretStore(dir, broken);
  assert.equal(store.save("berto.example", "secret-key"), "file");
  const file = join(dir, "credentials");
  if (process.platform !== "win32") assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.deepEqual(store.load("berto.example"), { key: "secret-key", where: "file" });
  store.delete("berto.example");
  assert.equal(existsSync(file), false);
});

test("uses the keyring when it works, and writes no file", () => {
  const dir = mkdtempSync(join(tmpdir(), "berto-secret-"));
  const store = new SecretStore(dir, memory());
  assert.equal(store.save("localhost:3000", "k1"), "keyring");
  assert.equal(existsSync(join(dir, "credentials")), false);
  assert.deepEqual(store.load("localhost:3000"), { key: "k1", where: "keyring" });
});
