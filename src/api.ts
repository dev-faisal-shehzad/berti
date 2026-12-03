/** Berto's runner endpoints: start a pairing, wait for approval, check or remove the machine. */

export class ExpiredError extends Error {
  constructor() {
    super("The code expired before it was approved.");
  }
}
export class DeniedError extends Error {
  constructor() {
    super("The connection was not approved in Berto.");
  }
}
export class UnauthorizedError extends Error {
  constructor() {
    super("Berto no longer accepts this machine's key.");
  }
}

export interface MachineInfo {
  hardware_id: string;
  hostname?: string;
  os: string;
  os_version?: string;
  arch?: string;
  runner_version?: string;
}

export interface Pairing {
  device_code: string;
  user_code: string;
  verification_url: string;
  expires_in: number;
  interval: number;
}

export interface Claim {
  key: string;
  machine: { id: number; name: string };
  organization: { id: number; name: string };
  user: { name: string };
}

interface Envelope<T> {
  success: boolean;
  code?: string;
  message?: string;
  data?: T;
}

export type Sleep = (ms: number, signal?: AbortSignal) => Promise<void>;

export const sleep: Sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });

export class ApiClient {
  constructor(private readonly baseUrl: string) {}

  private async request<T>(
    method: string,
    path: string,
    opts: { key?: string; body?: unknown; signal?: AbortSignal } = {},
  ) {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (opts.key) headers["X-API-Key"] = opts.key;
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl.replace(/\/+$/, "")}${path}`, {
        method,
        headers,
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
        signal: opts.signal ?? AbortSignal.timeout(30_000),
      });
    } catch (error) {
      throw new Error(`Couldn't reach Berto at ${this.baseUrl}: ${(error as Error).message}`);
    }
    const env = (await res.json().catch(() => ({}))) as Envelope<T>;
    return { status: res.status, env };
  }

  private failure(status: number, env: Envelope<unknown>) {
    return new Error(env.message ? `Berto answered ${status}: ${env.message}` : `Berto answered ${status}`);
  }

  async startPairing(info: MachineInfo): Promise<Pairing> {
    const { status, env } = await this.request<Pairing>("POST", "/api/v1/runner/pairings", { body: info });
    if (status === 429) throw new Error("Too many connect attempts from this network. Wait a while, then try again.");
    if ((status !== 201 && status !== 200) || !env.data) throw this.failure(status, env);
    return env.data;
  }

  /** Waits `interval` seconds between tries until the code is approved, denied or expires; slow_down adds 5 s. */
  async pollToken(deviceCode: string, interval: number, wait: Sleep = sleep, signal?: AbortSignal): Promise<Claim> {
    let ms = (interval > 0 ? interval : 5) * 1000;
    for (;;) {
      await wait(ms, signal);
      let answer: { status: number; env: Envelope<Claim> };
      try {
        answer = await this.request<Claim>("POST", "/api/v1/runner/pairings/token", {
          body: { device_code: deviceCode },
          signal,
        });
      } catch (error) {
        if (signal?.aborted) throw error;
        continue;
      }
      const { status, env } = answer;
      if (status === 200 && env.data) return env.data;
      if (status === 428 || status >= 500) continue;
      if (status === 429) {
        ms += 5000;
        continue;
      }
      if (status === 410) throw new ExpiredError();
      if (status === 403) throw new DeniedError();
      throw this.failure(status, env);
    }
  }

  /** Berto still knows this machine: returns its pause reason (null when not paused). */
  async checkMachine(key: string): Promise<{ pausedReason: string | null }> {
    const { status, env } = await this.request<{ machine: { paused_reason?: string | null } }>(
      "GET",
      "/api/v1/runner/machine",
      { key, signal: AbortSignal.timeout(10_000) },
    );
    if (status === 200) return { pausedReason: env.data?.machine?.paused_reason ?? null };
    if (status === 401 || status === 403) throw new UnauthorizedError();
    throw this.failure(status, env);
  }

  async removeMachine(key: string): Promise<void> {
    const { status, env } = await this.request("DELETE", "/api/v1/runner/machine", {
      key,
      signal: AbortSignal.timeout(15_000),
    });
    if (status === 200 || status === 401 || status === 403) return;
    throw this.failure(status, env);
  }
}
