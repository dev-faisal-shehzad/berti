import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { type WebSocket, WebSocketServer } from "ws";
import { IDENTIFIER, session } from "./cable.js";

async function fakeCable(script: (ws: WebSocket) => void, received: unknown[] = []) {
  const server = createServer();
  const wss = new WebSocketServer({ noServer: true });
  server.on("upgrade", (req, socket, head) => {
    if (req.headers.authorization !== "Bearer test-key") {
      socket.end("HTTP/1.1 401 Unauthorized\r\n\r\n");
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.send(JSON.stringify({ type: "welcome" }));
      ws.on("message", (raw) => {
        const msg = JSON.parse(raw.toString());
        received.push(msg);
        if (msg.command === "subscribe")
          ws.send(JSON.stringify({ type: "confirm_subscription", identifier: IDENTIFIER }));
      });
      script(ws);
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `ws://127.0.0.1:${port}/cable`,
    close: () => {
      for (const client of wss.clients) client.terminate();
      return new Promise<void>((r) => server.close(() => r()));
    },
  };
}

const later = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("subscribes to RunnerChannel and sends a heartbeat with the version", async () => {
  const received: Array<Record<string, string>> = [];
  const srv = await fakeCable((ws) => {
    const timer = setInterval(() => ws.send(JSON.stringify({ type: "ping", message: Date.now() })), 50);
    ws.on("close", () => clearInterval(timer));
  }, received);
  const stop = new AbortController();
  const run = session(
    { url: srv.url, key: "test-key", version: "1.2.3", heartbeatMs: 100, pingTimeoutMs: 1000 },
    {
      signal: stop.signal,
    },
  );
  await later(400);
  stop.abort();
  await run;
  await srv.close();
  assert.equal(received[0]?.command, "subscribe");
  assert.equal(received[0]?.identifier, IDENTIFIER);
  const beat = received.find((m) => m.command === "message");
  assert.ok(beat, "no heartbeat sent");
  assert.equal(beat.identifier, IDENTIFIER);
  assert.deepEqual(JSON.parse(beat.data ?? "null"), { action: "heartbeat", runner_version: "1.2.3" });
});

test("a removed message ends the session as removed", async () => {
  const srv = await fakeCable((ws) => {
    setTimeout(() => ws.send(JSON.stringify({ identifier: IDENTIFIER, message: { type: "removed" } })), 100);
  });
  const out = await session({ url: srv.url, key: "test-key", version: "1", heartbeatMs: 60_000, pingTimeoutMs: 5000 });
  await srv.close();
  assert.equal(out.kind, "removed");
});

test("a paused message carries its reason", async () => {
  const srv = await fakeCable((ws) => {
    setTimeout(
      () => ws.send(JSON.stringify({ identifier: IDENTIFIER, message: { type: "paused", reason: "member_blocked" } })),
      100,
    );
  });
  const out = await session({ url: srv.url, key: "test-key", version: "1", heartbeatMs: 60_000, pingTimeoutMs: 5000 });
  await srv.close();
  assert.deepEqual([out.kind, out.reason], ["paused", "member_blocked"]);
});

test("a silent server counts as lost", async () => {
  const srv = await fakeCable(() => {});
  const started = Date.now();
  const out = await session({ url: srv.url, key: "test-key", version: "1", heartbeatMs: 60_000, pingTimeoutMs: 300 });
  await srv.close();
  assert.equal(out.kind, "lost");
  assert.ok(Date.now() - started < 1500, "took too long to notice silence");
});

test("a refused key is rejected", async () => {
  const srv = await fakeCable(() => {});
  const out = await session({ url: srv.url, key: "wrong", version: "1", heartbeatMs: 60_000, pingTimeoutMs: 1000 });
  await srv.close();
  assert.equal(out.kind, "rejected");
});

test("an unauthorized disconnect frame is rejected", async () => {
  const srv = await fakeCable((ws) => {
    ws.send(JSON.stringify({ type: "disconnect", reason: "unauthorized", reconnect: false }));
  });
  const out = await session({ url: srv.url, key: "test-key", version: "1", heartbeatMs: 60_000, pingTimeoutMs: 1000 });
  await srv.close();
  assert.equal(out.kind, "rejected");
});
