import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { App } from "./app.js";
import { saveConfig } from "./config.js";

test("connect refuses when a machine is already saved", async () => {
  const dir = mkdtempSync(join(tmpdir(), "berto-app-"));
  saveConfig(dir, {
    api: "http://localhost:3000",
    machine_id: 4,
    machine_name: "Faisal's Mac",
    workspace: "Acme",
    user: "Faisal",
  });
  const app = new App({ configDir: dir, write: () => {} });
  await assert.rejects(
    app.connect("http://localhost:3000"),
    /This machine is connected to Acme as Faisal's Mac\. Run `berti disconnect` first\./,
  );
});
