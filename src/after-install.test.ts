import assert from "node:assert/strict";
import { test } from "node:test";
import { afterInstall } from "./after-install.js";
import { SKIP_RESTART_ENV } from "./update.js";

function deps(connected: boolean, autostartOn: boolean, calls: string[]) {
  return {
    connected: () => connected,
    restart: () => {
      calls.push("restart");
      return autostartOn;
    },
  };
}

const global = { npm_config_global: "true" };

test("a global install on a connected machine restarts the background runner", () => {
  const calls: string[] = [];
  assert.equal(afterInstall(global, deps(true, true, calls)), "restarted");
  assert.deepEqual(calls, ["restart"]);
});

test("autostart that was switched off stays off", () => {
  assert.equal(afterInstall(global, deps(true, false, [])), "autostart off");
});

test("a machine that isn't connected is left alone", () => {
  const calls: string[] = [];
  assert.equal(afterInstall(global, deps(false, true, calls)), "not connected");
  assert.deepEqual(calls, []);
});

test("an install inside a checkout (npm ci) never touches autostart", () => {
  const calls: string[] = [];
  assert.equal(afterInstall({}, deps(true, true, calls)), "skipped");
  assert.deepEqual(calls, []);
});

test("berti update restarts by itself, so its install doesn't", () => {
  const calls: string[] = [];
  assert.equal(afterInstall({ ...global, [SKIP_RESTART_ENV]: "1" }, deps(true, true, calls)), "skipped");
  assert.deepEqual(calls, []);
});
