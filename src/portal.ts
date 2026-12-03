import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { page } from "./portal-page.js";
import { LEVELS, type Level, type Store } from "./store.js";

export interface PortalInfo {
  connected: boolean;
  machine: string;
  workspace: string;
  user: string;
  api: string;
  /** Pre-fills the page's Connect form: the last Berto used here, else BERTO_API, else the default. */
  default_api: string;
  version: string;
  node: string;
  autostart: string;
}

export interface PingResult {
  ok: boolean;
  state: "accepted" | "paused" | "removed" | "unreachable" | "not_connected";
  ms: number | null;
  message: string;
}

/** A connect started from the page: waiting shows the code to approve; the rest say how it ended. */
export interface PairingView {
  state: "idle" | "waiting" | "connected" | "failed" | "cancelled";
  api?: string;
  code?: string;
  url?: string;
  expires_at?: string;
  message?: string;
}

export interface PortalActions {
  connect?: { start(api: string): Promise<PairingView>; status(): PairingView; cancel(): void };
  disconnect?: () => Promise<{ ok: boolean; message: string }>;
}

export interface Portal {
  url: string;
  port: number;
  close(): Promise<void>;
}

const COOKIE = "berti";
/** How each connection event starts in the log (app.ts); the page's status chip reads the newest of them. */
const STATE_PREFIXES = [
  "Starting",
  "● Connected",
  "Paused",
  "Connection lost",
  "Berto refused",
  "Stopped",
  "This machine was removed",
];

function same(a: string, b: string): boolean {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

function cookieToken(req: IncomingMessage): string {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === COOKIE) return value.join("=");
  }
  return "";
}

/**
 * The machine's own page, for its developer only: 127.0.0.1, a random port, and a one-time key.
 * Other host names (DNS rebinding) and other sites' requests are refused before anything else.
 */
export function startPortal(
  opts: PortalActions & {
    store: Store;
    info: () => PortalInfo;
    ping?: () => Promise<PingResult>;
    token?: string;
    port?: number;
  },
): Promise<Portal> {
  const token = opts.token ?? randomBytes(24).toString("base64url");

  const server = createServer((req, res) => {
    const port = (server.address() as { port: number }).port;
    const send = (status: number, type: string, body: string, headers: Record<string, string> = {}) => {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "X-Frame-Options": "DENY",
        ...headers,
      });
      res.end(body);
    };
    const json = (status: number, body: unknown) => send(status, "application/json", JSON.stringify(body));

    const hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    if (!hosts.includes(req.headers.host ?? "")) return send(403, "text/plain", "Not allowed.");
    const origin = req.headers.origin;
    if (origin && !hosts.some((host) => origin === `http://${host}`)) return send(403, "text/plain", "Not allowed.");
    const url = new URL(req.url ?? "/", `http://${hosts[0]}`);
    // Actions are POSTs; browsers always send Origin on a POST, so require it.
    const allowed = METHODS[url.pathname] ?? ["GET"];
    if (!allowed.includes(req.method ?? "")) return send(405, "text/plain", `Only ${allowed.join(" or ")}.`);
    if (req.method === "POST" && !origin) return send(403, "text/plain", "Not allowed.");

    const linkToken = url.searchParams.get("token");
    if (url.pathname === "/" && linkToken !== null) {
      if (!same(linkToken, token)) return unauthorized(send);
      return send(303, "text/plain", "", {
        Location: "/",
        "Set-Cookie": `${COOKIE}=${token}; HttpOnly; SameSite=Strict; Path=/`,
      });
    }
    if (!same(cookieToken(req), token)) return unauthorized(send);

    if (url.pathname === "/") {
      const nonce = randomBytes(16).toString("base64url");
      return send(200, "text/html; charset=utf-8", page(nonce), {
        "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      });
    }
    if (url.pathname === "/api/info") {
      const last = opts.store.lastStartingWith(STATE_PREFIXES);
      return json(200, { ...opts.info(), counts: opts.store.counts(), last });
    }
    if (url.pathname === "/api/logs") {
      const { page, perPage, ...query } = logQuery(url.searchParams);
      const result = opts.store.list({ ...query, limit: perPage, offset: query.afterId ? 0 : (page - 1) * perPage });
      return json(200, { ...result, page, per_page: perPage });
    }
    if (req.method === "POST" && url.pathname !== "/api/ping") {
      // JSON only: a plain HTML form can't send it, which keeps other pages from posting here even without Origin checks.
      if (!(req.headers["content-type"] ?? "").startsWith("application/json"))
        return send(415, "text/plain", "Send JSON.");
      return readJson(req).then(
        (body) => act(url.pathname, body),
        () => json(400, { ok: false, message: "That request wasn't valid JSON." }),
      );
    }
    if (url.pathname === "/api/connect") {
      return json(200, opts.connect?.status() ?? { state: "idle" });
    }
    if (url.pathname === "/api/ping") {
      if (!opts.ping)
        return json(200, { ok: false, state: "not_connected", ms: null, message: "Ping isn't available." });
      opts.ping().then(
        (result) => json(200, result),
        (error: Error) => json(200, { ok: false, state: "unreachable", ms: null, message: error.message }),
      );
      return;
    }
    return send(404, "text/plain", "Not found.");

    function act(path: string, body: Record<string, unknown>) {
      const fail = (status: number, message: string) => json(status, { ok: false, message });
      if (path === "/api/connect") {
        if (!opts.connect) return fail(404, "Connecting from this page isn't available.");
        const api = typeof body.api === "string" ? body.api.trim() : "";
        if (!api) return fail(400, "Type Berto's address first.");
        return opts.connect.start(api).then(
          (view) => json(200, view),
          (error: Error) => fail(400, error.message),
        );
      }
      if (path === "/api/connect/cancel") {
        opts.connect?.cancel();
        return json(200, opts.connect?.status() ?? { state: "idle" });
      }
      if (path === "/api/disconnect") {
        if (!opts.disconnect) return fail(404, "Disconnecting from this page isn't available.");
        if (body.confirm !== "disconnect") return fail(400, "Confirm the disconnect first.");
        return opts.disconnect().then(
          (result) => json(200, result),
          (error: Error) => fail(400, error.message),
        );
      }
      return send(404, "text/plain", "Not found.");
    }
  });

  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(opts.port ?? 0, "127.0.0.1", () => {
      const { port } = server.address() as { port: number };
      resolve({
        url: `http://127.0.0.1:${port}/?token=${token}`,
        port,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

const METHODS: Record<string, string[]> = {
  "/api/ping": ["POST"],
  "/api/connect": ["GET", "POST"],
  "/api/connect/cancel": ["POST"],
  "/api/disconnect": ["POST"],
};

/** Reads a small JSON object body (4 KB at most). */
function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk: string) => {
      raw += chunk;
      if (raw.length > 4096) {
        reject(new Error("too large"));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        const value = raw ? JSON.parse(raw) : {};
        if (value && typeof value === "object" && !Array.isArray(value)) resolve(value as Record<string, unknown>);
        else reject(new Error("not an object"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function unauthorized(send: (status: number, type: string, body: string) => void) {
  send(401, "text/plain; charset=utf-8", "This page needs its key. Run `berti open` to get a fresh link.");
}

function logQuery(params: URLSearchParams) {
  const number = (key: string) => {
    const value = Number(params.get(key));
    return Number.isInteger(value) && value > 0 ? value : undefined;
  };
  const perPage = number("per_page") ?? number("limit") ?? 50;
  return {
    page: number("page") ?? 1,
    perPage: Math.min(perPage, 200),
    beforeId: number("before_id"),
    afterId: number("after_id"),
    levels: (params.get("levels") ?? "").split(",").filter((l): l is Level => LEVELS.includes(l as Level)),
    q: params.get("q") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  };
}
