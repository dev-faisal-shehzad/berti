import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { App } from "./app.js";
import { saveConfig } from "./config.js";
import { latestRelease, npmCli, type Updater } from "./update.js";
import { VERSION } from "./version.js";

const ok = (body: unknown) => (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;

test("latestRelease reads the tag and picks that version's tarball", async () => {
  const release = await latestRelease(
    ok({
      tag_name: "v0.3.0",
      assets: [
        { name: "berti.tgz", browser_download_url: "https://example.test/latest.tgz" },
        { name: "berti-0.3.0.tgz", browser_download_url: "https://example.test/0.3.0.tgz" },
      ],
    }),
  );
  assert.deepEqual(release, { version: "0.3.0", tarball: "https://example.test/0.3.0.tgz" });
});

test("latestRelease says when GitHub is limiting requests", async () => {
  const limited = (async () => new Response("{}", { status: 403 })) as typeof fetch;
  await assert.rejects(latestRelease(limited), /GitHub is limiting requests from this network/);
});

test("latestRelease refuses a release without the package", async () => {
  await assert.rejects(latestRelease(ok({ tag_name: "v0.3.0", assets: [] })), /has no berti package/);
});

test("npmCli finds the npm that belongs to the running Node", () => {
  const all = () => true;
  assert.equal(
    npmCli("/Users/me/.nvm/versions/node/v22.13.0/bin/node", "darwin", all),
    "/Users/me/.nvm/versions/node/v22.13.0/lib/node_modules/npm/bin/npm-cli.js",
  );
  assert.equal(
    npmCli("C:\\nvm\\v22.13.0\\node.exe", "win32", all),
    "C:\\nvm\\v22.13.0\\node_modules\\npm\\bin\\npm-cli.js",
  );
  assert.equal(
    npmCli("/usr/bin/node", "linux", () => false),
    null,
  );
});

function fakeUpdater(version: string, calls: string[]): Updater {
  return {
    latest: async () => ({ version, tarball: `https://example.test/${version}.tgz` }),
    install: (tarball) => {
      calls.push(`install ${tarball}`);
    },
    restart: () => {
      calls.push("restart");
      return true;
    },
  };
}

function app(dir: string, updater: Updater, out: string[]) {
  return new App({ configDir: dir, write: (text) => out.push(text), updater });
}

test("update does nothing when this is already the latest version", async () => {
  const calls: string[] = [];
  const out: string[] = [];
  await app(mkdtempSync(join(tmpdir(), "berto-update-")), fakeUpdater(VERSION, calls), out).update();
  assert.deepEqual(calls, []);
  assert.match(out.join(""), new RegExp(`Berti ${VERSION.replace(/\./g, "\\.")} is the latest version\\.`));
});

test("update installs a newer version and restarts a connected machine's runner", async () => {
  const dir = mkdtempSync(join(tmpdir(), "berto-update-"));
  saveConfig(dir, { api: "http://localhost:3000", machine_id: 1, machine_name: "Mac", workspace: "Acme", user: "F" });
  const calls: string[] = [];
  const out: string[] = [];
  await app(dir, fakeUpdater("99.0.0", calls), out).update();
  assert.deepEqual(calls, ["install https://example.test/99.0.0.tgz", "restart"]);
  const text = out.join("");
  assert.match(text, /Updating Berti .* → 99\.0\.0/);
  assert.match(text, /✓ Installed 99\.0\.0/);
  assert.match(text, /✓ Restarted the background runner on 99\.0\.0/);
});

test("update leaves the runner alone when this machine isn't connected", async () => {
  const calls: string[] = [];
  const out: string[] = [];
  await app(mkdtempSync(join(tmpdir(), "berto-update-")), fakeUpdater("99.0.0", calls), out).update();
  assert.deepEqual(calls, ["install https://example.test/99.0.0.tgz"]);
  assert.match(out.join(""), /Next: berti connect/);
});
