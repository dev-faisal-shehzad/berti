import WebSocket from "ws";

export const IDENTIFIER = JSON.stringify({ channel: "RunnerChannel" });

/** lost: reconnect with back-off. paused: try again in 5 minutes. removed: forget. rejected: check with Berto. */
export type OutcomeKind = "lost" | "paused" | "removed" | "rejected";

export interface Outcome {
  kind: OutcomeKind;
  reason?: string;
  error?: string;
}

export interface CableOptions {
  url: string;
  key: string;
  version: string;
  heartbeatMs?: number;
  pingTimeoutMs?: number;
}

/** One connection to Berto's Action Cable, until it ends; onConnected runs once the subscription is confirmed. */
export function session(
  opts: CableOptions,
  hooks: { signal?: AbortSignal; onConnected?: () => void } = {},
): Promise<Outcome> {
  const heartbeatMs = opts.heartbeatMs ?? 30_000;
  const pingTimeoutMs = opts.pingTimeoutMs ?? 10_000;

  return new Promise((resolve) => {
    let done = false;
    let heartbeat: NodeJS.Timeout | undefined;
    let silence: NodeJS.Timeout | undefined;
    const ws = new WebSocket(opts.url, { headers: { Authorization: `Bearer ${opts.key}` }, handshakeTimeout: 15_000 });

    const finish = (outcome: Outcome) => {
      if (done) return;
      done = true;
      clearInterval(heartbeat);
      clearTimeout(silence);
      hooks.signal?.removeEventListener("abort", onAbort);
      ws.removeAllListeners();
      ws.on("error", () => {});
      ws.terminate();
      resolve(outcome);
    };
    const onAbort = () => finish({ kind: "lost", error: "stopped" });
    if (hooks.signal?.aborted) return onAbort();
    hooks.signal?.addEventListener("abort", onAbort, { once: true });

    const resetSilence = () => {
      clearTimeout(silence);
      silence = setTimeout(() => finish({ kind: "lost", error: "no word from Berto for a while" }), pingTimeoutMs);
    };
    const perform = (data: Record<string, string>) =>
      ws.send(JSON.stringify({ command: "message", identifier: IDENTIFIER, data: JSON.stringify(data) }));
    const beat = () => perform({ action: "heartbeat", runner_version: opts.version });

    ws.on("unexpected-response", (_req, res) => {
      const status = res.statusCode ?? 0;
      finish({ kind: [401, 403, 404].includes(status) ? "rejected" : "lost", error: `HTTP ${status}` });
    });
    ws.on("error", (error) => finish({ kind: "lost", error: error.message }));
    ws.on("close", (code) => finish({ kind: "lost", error: `connection closed (${code})` }));
    ws.on("open", () => {
      resetSilence();
      ws.send(JSON.stringify({ command: "subscribe", identifier: IDENTIFIER }));
    });
    ws.on("message", (raw) => {
      resetSilence();
      let frame: { type?: string; reason?: string; message?: { type?: string; reason?: string } };
      try {
        frame = JSON.parse(raw.toString());
      } catch {
        return;
      }
      switch (frame.type) {
        case "confirm_subscription":
          hooks.onConnected?.();
          beat();
          heartbeat = setInterval(beat, heartbeatMs);
          return;
        case "reject_subscription":
          return finish({ kind: "rejected", error: "Berto refused this machine" });
        case "disconnect":
          if (frame.reason === "unauthorized")
            return finish({ kind: "rejected", error: "Berto refused this machine's key" });
          return finish({ kind: "lost", error: `Berto closed the connection: ${frame.reason ?? "no reason"}` });
      }
      if (frame.message?.type === "removed") return finish({ kind: "removed" });
      if (frame.message?.type === "paused") return finish({ kind: "paused", reason: frame.message.reason });
    });
  });
}
