import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { ApiClient, DeniedError, ExpiredError, UnauthorizedError } from "./api.js";

type Handler = (req: IncomingMessage, body: string, res: ServerResponse) => void;

async function serve(handler: Handler): Promise<{ url: string; close: () => Promise<void> }> {
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => handler(req, body, res));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, close: () => new Promise((r) => server.close(() => r())) };
}

function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

const noSleep = async () => {};

test("startPairing sends the machine and reads the data envelope", async () => {
  const srv = await serve((req, body, res) => {
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/api/v1/runner/pairings");
    const sent = JSON.parse(body);
    assert.equal(sent.hardware_id, "hw");
    assert.equal(sent.os, "macos");
    reply(res, 201, {
      success: true,
      data: {
        device_code: "dc",
        user_code: "ABCD-2345",
        verification_url: "http://x/approve",
        expires_in: 600,
        interval: 5,
      },
    });
  });
  const pairing = await new ApiClient(srv.url).startPairing({ hardware_id: "hw", os: "macos" });
  await srv.close();
  assert.equal(pairing.device_code, "dc");
  assert.equal(pairing.user_code, "ABCD-2345");
  assert.equal(pairing.interval, 5);
});

test("pollToken waits through pending and slow_down, then returns the claim", async () => {
  let calls = 0;
  const srv = await serve((_req, _body, res) => {
    calls += 1;
    if (calls === 1) return reply(res, 428, { success: false, code: "authorization_pending" });
    if (calls === 2) return reply(res, 429, { success: false, code: "slow_down" });
    reply(res, 200, {
      success: true,
      data: {
        key: "the-key",
        machine: { id: 7, name: "mac" },
        organization: { id: 1, name: "Acme" },
        user: { name: "Faisal" },
      },
    });
  });
  const waits: number[] = [];
  const claim = await new ApiClient(srv.url).pollToken("dc", 5, async (ms) => void waits.push(ms));
  await srv.close();
  assert.equal(claim.key, "the-key");
  assert.equal(claim.machine.id, 7);
  assert.equal(claim.organization.name, "Acme");
  assert.deepEqual(waits, [5000, 5000, 10000]);
});

test("pollToken stops on expired and denied", async () => {
  for (const [status, error] of [
    [410, ExpiredError],
    [403, DeniedError],
  ] as const) {
    const srv = await serve((_req, _body, res) => reply(res, status, { success: false }));
    await assert.rejects(new ApiClient(srv.url).pollToken("dc", 5, noSleep), error);
    await srv.close();
  }
});

test("checkMachine sends X-API-Key and returns the pause reason", async () => {
  const srv = await serve((req, _body, res) => {
    if (req.headers["x-api-key"] === "good") {
      return reply(res, 200, {
        success: true,
        data: { machine: { id: 3, name: "m", paused_reason: "member_blocked" } },
      });
    }
    reply(res, 401, { success: false });
  });
  const client = new ApiClient(srv.url);
  assert.deepEqual(await client.checkMachine("good"), { pausedReason: "member_blocked" });
  await assert.rejects(client.checkMachine("bad"), UnauthorizedError);
  await srv.close();
});
