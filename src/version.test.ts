import assert from "node:assert/strict";
import { test } from "node:test";
import { compareVersions, MIN_NODE, nodeTooOldMessage } from "./version.js";

test("compareVersions orders by major, minor, then patch, ignoring a leading v", () => {
  assert.equal(compareVersions("0.2.0", "0.2.0"), 0);
  assert.equal(compareVersions("v0.10.0", "0.9.9"), 1);
  assert.equal(compareVersions("22.12.0", "22.13.0"), -1);
  assert.equal(compareVersions("20.19.6", "22.13.0"), -1);
  assert.equal(compareVersions("24.0.0", "22.13.0"), 1);
  assert.equal(compareVersions("1.2", "1.2.0"), 0);
});

test("MIN_NODE comes from package.json engines", () => {
  assert.equal(MIN_NODE, "22.13.0");
});

test("the Node message names both versions and the commands to fix it", () => {
  const mac = nodeTooOldMessage("20.19.6", "darwin");
  assert.match(mac, /needs Node\.js 22\.13\.0 or newer, and this is Node 20\.19\.6/);
  assert.match(mac, /nvm install 22\n/);
  assert.match(mac, /nvm alias default 22\n/);
  assert.match(
    mac,
    /npm install -g https:\/\/github\.com\/dev-faisal-shehzad\/berti\/releases\/latest\/download\/berti\.tgz/,
  );

  const windows = nodeTooOldMessage("20.19.6", "win32");
  assert.match(windows, /nvm install 22\.13\.0\n/);
  assert.match(windows, /nvm use 22\.13\.0\n/);
});
