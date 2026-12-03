import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { type PairingView, type Portal, startPortal } from "./portal.js";
import { openStore, type Store } from "./store.js";

let store: Store;
let portal: Portal;
let pings = 0;
let pairing: PairingView = { state: "idle" };
const started: string[] = [];
let cancels = 0;
let disconnects = 0;

before(async () => {
  const opened = openStore(mkdtempSync(join(tmpdir(), "berto-portal-")));
  assert.ok(opened);
  store = opened;
  store.add("info", "● Connected. Waiting for work.");
  store.add("warn", "Connection lost (timeout). Reconnecting in 2s.");
  portal = await startPortal({
    store,
    token: "right-token",
    ping: async () => {
      pings++;
      return { ok: true, state: "accepted", ms: 42, message: "Berto answered in 42 ms. This machine is accepted." };
    },
    connect: {
      start: async (api) => {
        started.push(api);
        pairing = {
          state: "waiting",
          api,
          code: "KQ7M-4XPD-9TRH",
          url: `${api}/workspace/machines/approve`,
          expires_at: "2026-12-03T10:15:00Z",
        };
        return pairing;
      },
      status: () => pairing,
      cancel: () => {
        cancels++;
        pairing = { state: "cancelled" };
      },
    },
    disconnect: async () => {
      disconnects++;
      return { ok: true, message: "Disconnected Faisal's Mac from Acme." };
    },
    info: () => ({
      connected: true,
      machine: "Faisal's Mac",
      workspace: "Acme",
      user: "Faisal",
      api: "http://localhost:3000",
      default_api: "http://localhost:3000",
      version: "0.3.0",
      node: "22.13.0",
      autostart: "on (a LaunchAgent)",
    }),
  });
});

after(async () => {
  await portal.close();
  store.close();
});

function get(path: string, headers: Record<string, string> = {}, method = "GET", body?: string) {
  return new Promise<{ status: number; headers: Record<string, unknown>; body: string }>((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port: portal.port, path, method, headers: { host: `127.0.0.1:${portal.port}`, ...headers } },
      (res) => {
        let body = "";
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}

const cookie = { cookie: "berti=right-token" };

test("listens on 127.0.0.1 only and hands out a link with the key", () => {
  assert.equal(portal.url, `http://127.0.0.1:${portal.port}/?token=right-token`);
});

test("trades the key in the link for a cookie, then drops it from the address", async () => {
  const res = await get("/?token=right-token");
  assert.equal(res.status, 303);
  assert.equal(res.headers.location, "/");
  assert.match(String(res.headers["set-cookie"]), /berti=right-token; HttpOnly; SameSite=Strict; Path=\//);
});

test("refuses without the key, or with a wrong one", async () => {
  assert.equal((await get("/")).status, 401);
  assert.equal((await get("/?token=wrong")).status, 401);
  assert.equal((await get("/api/logs", { cookie: "berti=wrong" })).status, 401);
});

test("refuses another host name, which is how DNS rebinding reaches a local server", async () => {
  assert.equal((await get("/api/logs", { ...cookie, host: "evil.example:80" })).status, 403);
});

test("refuses requests sent from another website", async () => {
  assert.equal((await get("/api/logs", { ...cookie, origin: "https://evil.example" })).status, 403);
  assert.equal((await get("/api/logs", { ...cookie, origin: `http://127.0.0.1:${portal.port}` })).status, 200);
});

test("serves the page with a strict content security policy", async () => {
  const res = await get("/", cookie);
  assert.equal(res.status, 200);
  const csp = String(res.headers["content-security-policy"]);
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'nonce-[\w-]+'/);
  assert.match(res.body, /Berti/);
  assert.equal(res.headers["cache-control"], "no-store");
});

test("pages by number with a page size", async () => {
  const page = JSON.parse((await get("/api/logs?page=2&per_page=1", cookie)).body);
  assert.deepEqual(
    page.lines.map((l: { message: string }) => l.message),
    ["● Connected. Waiting for work."],
  );
  assert.equal(page.total, 2);
  assert.equal(page.page, 2);
  assert.equal(page.per_page, 1);
});

test("Ping Berto is a POST from this page only, and answers what Berto said", async () => {
  const origin = { origin: `http://127.0.0.1:${portal.port}` };
  assert.equal((await get("/api/ping", { ...cookie, ...origin })).status, 405, "GET doesn't ping");
  assert.equal((await get("/api/ping", cookie, "POST")).status, 403, "a POST without an Origin is refused");
  assert.equal((await get("/api/ping", { ...cookie, origin: "https://evil.example" }, "POST")).status, 403);
  assert.equal((await get("/api/ping", origin, "POST")).status, 401, "needs the key");
  assert.equal(pings, 0);

  const res = await get("/api/ping", { ...cookie, ...origin }, "POST");
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), {
    ok: true,
    state: "accepted",
    ms: 42,
    message: "Berto answered in 42 ms. This machine is accepted.",
  });
  assert.equal(pings, 1);
});

test("the logs API pages and filters the store", async () => {
  const all = JSON.parse((await get("/api/logs", cookie)).body);
  assert.deepEqual(
    all.lines.map((l: { message: string }) => l.message),
    ["Connection lost (timeout). Reconnecting in 2s.", "● Connected. Waiting for work."],
  );
  const warnings = JSON.parse((await get("/api/logs?levels=warn", cookie)).body);
  assert.equal(warnings.lines.length, 1);
  const info = JSON.parse((await get("/api/info", cookie)).body);
  assert.equal(info.machine, "Faisal's Mac");
  assert.deepEqual(info.counts, { info: 1, warn: 1, error: 0 });
});

const page = { ...cookie, origin: "", "content-type": "application/json" };
const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  get(path, { ...page, origin: `http://127.0.0.1:${portal.port}`, ...headers }, "POST", JSON.stringify(body));

test("Connect starts a pairing with the address typed on the page, and reports it while it waits", async () => {
  const res = await post("/api/connect", { api: "http://localhost:3000" });
  assert.equal(res.status, 200);
  assert.equal(JSON.parse(res.body).code, "KQ7M-4XPD-9TRH");
  assert.deepEqual(started, ["http://localhost:3000"]);
  const status = JSON.parse((await get("/api/connect", cookie)).body);
  assert.equal(status.state, "waiting");
  assert.equal((await post("/api/connect/cancel", {})).status, 200);
  assert.equal(cancels, 1);
});

test("Connect and Disconnect are POSTs with JSON from this page only", async () => {
  assert.equal((await get("/api/disconnect", cookie)).status, 405);
  assert.equal(
    (await get("/api/disconnect", { ...page, origin: "https://evil.example" }, "POST", '{"confirm":"disconnect"}'))
      .status,
    403,
  );
  assert.equal(
    (await post("/api/disconnect", { confirm: "disconnect" }, { "content-type": "text/plain" })).status,
    415,
    "a plain form can't send JSON",
  );
  assert.equal((await post("/api/connect", { api: "" })).status, 400);
  assert.equal(disconnects, 0);
});

test("Disconnect needs the page's confirmation in the request", async () => {
  const refused = await post("/api/disconnect", {});
  assert.equal(refused.status, 400);
  assert.equal(disconnects, 0);
  const res = await post("/api/disconnect", { confirm: "disconnect" });
  assert.equal(res.status, 200);
  assert.deepEqual(JSON.parse(res.body), { ok: true, message: "Disconnected Faisal's Mac from Acme." });
  assert.equal(disconnects, 1);
});
