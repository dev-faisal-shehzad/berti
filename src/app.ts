import { exec } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { ApiClient, DeniedError, ExpiredError, type Pairing, sleep, UnauthorizedError } from "./api.js";
import * as autostart from "./autostart.js";
import { Backoff } from "./backoff.js";
import { session } from "./cable.js";
import {
  account,
  type Config,
  loadConfig,
  logPath,
  NotConnectedError,
  pidPath,
  removeConfig,
  saveConfig,
} from "./config.js";
import { hostname, machineId, osName, osVersion } from "./machine.js";
import { type PairingView, type PingResult, startPortal } from "./portal.js";
import { SecretStore, type Where } from "./secret.js";
import { type Level, openStore, type Store, storePath } from "./store.js";
import { systemUpdater, type Updater } from "./update.js";
import { compareVersions, VERSION } from "./version.js";

type Log = (line: string, level?: Level) => void;

export const DEFAULT_API = "https://api.berto.ai";
const PAUSE_RETRY_MS = 5 * 60_000;

const PAUSE_TEXT: Record<string, string> = {
  member_blocked: "you are blocked in this workspace",
  no_ticket_access: "your role can't use tickets, or ticket management is off",
};

interface Connected {
  machine: string;
  workspace: string;
  user: string;
  keyPlace: string;
  /** How it starts at login, or null with `autostartError` when that couldn't be set. */
  autostart: string | null;
  autostartError?: string;
}

export interface AppOptions {
  configDir: string;
  write: (text: string) => void;
  noBrowser?: boolean;
  updater?: Updater;
}

export class App {
  private readonly dir: string;
  private readonly write: (text: string) => void;
  private readonly noBrowser: boolean;
  private readonly secrets: SecretStore;
  private readonly updater: Updater;

  constructor(opts: AppOptions) {
    this.dir = opts.configDir;
    this.write = opts.write;
    this.noBrowser = opts.noBrowser ?? false;
    this.secrets = new SecretStore(this.dir);
    this.updater = opts.updater ?? systemUpdater(() => this.launch(), pidPath(this.dir));
  }

  private say(line = "") {
    this.write(`${line}\n`);
  }

  private keyPlace(where: Where) {
    if (where === "file") return `a file only you can read (${join(this.dir, "credentials")})`;
    if (process.platform === "darwin") return "macOS Keychain";
    if (process.platform === "win32") return "Windows Credential Manager";
    return "the system keyring";
  }

  private savedConfig(): Config | null {
    try {
      return loadConfig(this.dir);
    } catch (error) {
      if (error instanceof NotConnectedError) return null;
      throw error;
    }
  }

  async connect(apiInput: string): Promise<void> {
    const { pairing, approved } = await this.pair(apiInput);
    this.say();
    this.say("To connect this machine, approve it in Berto:");
    this.say(`  ${pairing.verification_url}`);
    this.say(`  Code: ${pairing.user_code}   (expires in ${Math.round(pairing.expires_in / 60)} minutes)`);
    this.say();
    this.say(
      !this.noBrowser && openBrowser(pairing.verification_url)
        ? "Opened your browser. Waiting for approval…"
        : "Open the link above in your browser. Waiting for approval…",
    );
    const done = await approved;
    this.say(`✓ Approved by ${done.user} · ${done.workspace} workspace`);
    this.say(`✓ Key saved in ${done.keyPlace}`);
    if (!done.autostart) {
      this.say(`! Couldn't set it to start at login (${done.autostartError}).`);
      this.say("  Run `berti run` to keep it connected.");
      return;
    }
    this.say(`✓ Starts at login (${done.autostart})`);
    this.say("● Running in the background. Check it with `berti status`.");
  }

  /** Starts a pairing; `approved` settles once Berto approves (key saved, autostart on) or refuses. */
  private async pair(
    apiInput: string,
    signal?: AbortSignal,
  ): Promise<{ api: string; pairing: Pairing; approved: Promise<Connected> }> {
    const saved = this.savedConfig();
    if (saved) {
      throw new Error(
        `This machine is connected to ${saved.workspace} as ${saved.machine_name}. Run \`berti disconnect\` first.`,
      );
    }
    const api = apiInput.trim().replace(/\/+$/, "");
    let parsed: URL;
    try {
      parsed = new URL(api);
    } catch {
      throw new Error(`"${api}" isn't a Berto address. Use something like ${DEFAULT_API}`);
    }
    if (!["http:", "https:"].includes(parsed.protocol)) throw new Error(`"${api}" isn't a Berto address.`);

    const client = new ApiClient(api);
    const pairing = await client.startPairing({
      hardware_id: machineId(),
      hostname: hostname(),
      os: osName(),
      os_version: osVersion(),
      arch: process.arch,
      runner_version: VERSION,
    });
    const deadline = AbortSignal.timeout((pairing.expires_in + 30) * 1000);
    const stop = signal ? AbortSignal.any([deadline, signal]) : deadline;
    const approved = (async (): Promise<Connected> => {
      let claim: Awaited<ReturnType<ApiClient["pollToken"]>>;
      try {
        claim = await client.pollToken(pairing.device_code, pairing.interval, sleep, stop);
      } catch (error) {
        if (signal?.aborted) throw new Error("Connecting was cancelled. Nothing was saved.");
        if (error instanceof ExpiredError || deadline.aborted) {
          throw new Error("The code expired. Get a new code to connect.");
        }
        if (error instanceof DeniedError) throw new Error("The connection was denied in Berto. Nothing was saved.");
        throw error;
      }
      const where = this.secrets.save(account(api), claim.key);
      saveConfig(this.dir, {
        api,
        machine_id: claim.machine.id,
        machine_name: claim.machine.name,
        workspace: claim.organization.name,
        user: claim.user.name,
      });
      const done: Connected = {
        machine: claim.machine.name,
        workspace: claim.organization.name,
        user: claim.user.name,
        keyPlace: this.keyPlace(where),
        autostart: null,
      };
      try {
        this.enableAutostart();
        done.autostart = autostart.description();
      } catch (error) {
        done.autostartError = (error as Error).message;
      }
      return done;
    })();
    return { api, pairing, approved };
  }

  private launch(): autostart.Launch {
    const script = process.argv[1];
    if (!script) throw new Error("can't find the berti script to start");
    return { node: process.execPath, script: realpathSync(script), logPath: join(this.dir, "launchd.log") };
  }

  private enableAutostart() {
    autostart.enable(this.launch());
  }

  /** Installs the newest release for this Node and restarts the background runner on it. */
  async update(): Promise<void> {
    const latest = await this.updater.latest();
    if (compareVersions(latest.version, VERSION) <= 0) {
      this.say(`Berti ${VERSION} is the latest version.`);
      return;
    }
    this.say(`Updating Berti ${VERSION} → ${latest.version}…`);
    this.updater.install(latest.tarball);
    this.say(`✓ Installed ${latest.version}`);
    if (!this.savedConfig()) {
      this.say("Next: berti connect");
      return;
    }
    if (this.updater.restart()) {
      this.say(`✓ Restarted the background runner on ${latest.version}`);
    } else {
      this.say("Autostart is off, so nothing was restarted. Run `berti run` again to use the new version.");
    }
  }

  /** Writes to runner.db (what `logs` and `open` read), or to runner.log when SQLite can't open. */
  private logger(): Log {
    const store = openStore(this.dir);
    const path = logPath(this.dir);
    if (!store) {
      try {
        if (statSync(path).size > 5 * 1024 * 1024) renameSync(path, `${path}.1`);
      } catch {
        // no log yet
      }
    }
    const toTerminal = Boolean(process.stdout.isTTY);
    return (line, level = "info") => {
      const at = new Date();
      const stamped = `${at.toISOString().replace("T", " ").slice(0, 19)} ${line}\n`;
      try {
        if (store) store.add(level, line, at);
        else appendFileSync(path, stamped, { mode: 0o600 });
      } catch {
        // keep running without a log
      }
      if (toTerminal) process.stdout.write(stamped);
    };
  }

  /** Stays connected until stopped or removed, reconnecting with back-off. */
  async run(signal: AbortSignal): Promise<void> {
    const config = this.savedConfig();
    if (!config) {
      this.say(new NotConnectedError().message);
      return;
    }
    const secret = this.secrets.load(account(config.api));
    if (!secret) {
      throw new Error("This machine's key is missing. Run `berti disconnect`, then connect again.");
    }
    const log = this.logger();
    const client = new ApiClient(config.api);
    const url = new URL("/cable", config.api);
    url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
    const backoff = new Backoff();
    log(`Starting berti ${VERSION} on Node ${process.versions.node} for ${config.machine_name} (${config.workspace})`);
    const pidFile = pidPath(this.dir);
    try {
      writeFileSync(pidFile, String(process.pid), { mode: 0o600 });
    } catch {
      // an update then restarts it through the system instead
    }
    try {
      return await this.stayConnected(config, secret.key, client, url.toString(), backoff, log, signal);
    } finally {
      try {
        if (readFileSync(pidFile, "utf8").trim() === String(process.pid)) rmSync(pidFile, { force: true });
      } catch {
        // already gone
      }
    }
  }

  private async stayConnected(
    config: Config,
    key: string,
    client: ApiClient,
    cableUrl: string,
    backoff: Backoff,
    log: Log,
    signal: AbortSignal,
  ): Promise<void> {
    while (!signal.aborted) {
      const outcome = await session(
        { url: cableUrl, key, version: VERSION },
        {
          signal,
          onConnected: () => {
            backoff.reset();
            log("● Connected. Waiting for work.");
          },
        },
      );
      if (signal.aborted) break;
      let waitMs = backoff.next();
      if (outcome.kind === "removed") return this.forget(config, log);
      if (outcome.kind === "paused") {
        log(
          `Paused by Berto (${PAUSE_TEXT[outcome.reason ?? ""] ?? outcome.reason ?? "no reason given"}). Trying again in 5 minutes.`,
          "warn",
        );
        waitMs = PAUSE_RETRY_MS;
      } else if (outcome.kind === "rejected") {
        try {
          const { pausedReason } = await client.checkMachine(key);
          if (pausedReason) {
            log(`Paused by Berto (${PAUSE_TEXT[pausedReason] ?? pausedReason}). Trying again in 5 minutes.`, "warn");
            waitMs = PAUSE_RETRY_MS;
          } else {
            log(`Berto refused the connection (${outcome.error}). Retrying in ${Math.round(waitMs / 1000)}s.`, "warn");
          }
        } catch (error) {
          if (error instanceof UnauthorizedError) return this.forget(config, log);
          log(`Berto refused the connection (${outcome.error}). Retrying in ${Math.round(waitMs / 1000)}s.`, "warn");
        }
      } else {
        log(`Connection lost (${outcome.error}). Reconnecting in ${Math.round(waitMs / 1000)}s.`, "warn");
      }
      try {
        await sleep(waitMs, signal);
      } catch {
        break;
      }
    }
    log("Stopped.");
  }

  /** Berto removed this machine: delete the key, settings and autostart. */
  private forget(config: Config, log: Log) {
    log("This machine was removed from Berto. Forgetting its key.", "warn");
    this.secrets.delete(account(config.api));
    removeConfig(this.dir);
    autostart.disable();
  }

  async status(): Promise<void> {
    const config = loadConfig(this.dir);
    const secret = this.secrets.load(account(config.api));
    this.say(`Connected to ${config.workspace} as ${config.machine_name} (${config.user})`);
    this.say(`Berto:      ${config.api}`);
    this.say(`Key:        ${secret ? this.keyPlace(secret.where) : "missing"}`);
    this.say(`Autostart:  ${autostart.enabled() ? `on (${autostart.description()})` : "off"}`);
    if (secret) {
      try {
        const { pausedReason } = await new ApiClient(config.api).checkMachine(secret.key);
        this.say(`In Berto:   ${pausedReason ? `paused (${PAUSE_TEXT[pausedReason] ?? pausedReason})` : "accepted"}`);
      } catch (error) {
        this.say(
          error instanceof UnauthorizedError
            ? "In Berto:   removed. Run `berti disconnect`, then connect again"
            : `In Berto:   couldn't check (${(error as Error).message})`,
        );
      }
    }
    this.say(`Runner:     ${VERSION} on Node ${process.versions.node}`);
    this.say(`Logs:       ${storePath(this.dir)} (read them with \`berti open\` or \`berti logs\`)`);
  }

  async disconnect(): Promise<void> {
    const { config, berto } = await this.forgetMachine();
    if (berto) {
      this.say(`! Couldn't tell Berto (${berto}).`);
      this.say(`  Remove ${config.machine_name} from My Machines in Berto.`);
    }
    this.say(`Disconnected ${config.machine_name} from ${config.workspace}.`);
  }

  /** Tells Berto to remove this machine, then deletes its key, settings and autostart; `berto` is why Berto wasn't told. */
  private async forgetMachine(): Promise<{ config: Config; berto: string | null }> {
    const config = loadConfig(this.dir);
    const key = account(config.api);
    const secret = this.secrets.load(key);
    let berto: string | null = null;
    if (secret) {
      try {
        await new ApiClient(config.api).removeMachine(secret.key);
      } catch (error) {
        berto = (error as Error).message;
      }
    }
    autostart.disable();
    this.secrets.delete(key);
    removeConfig(this.dir);
    return { config, berto };
  }

  autostart(mode: string | undefined): void {
    if (mode === "off") {
      autostart.disable();
      this.say("Berti won't start at login. Run `berti run` to connect by hand.");
      return;
    }
    if (mode !== "on") throw new Error("Usage: berti autostart on|off");
    loadConfig(this.dir);
    this.enableAutostart();
    this.say(`Berti starts at login (${autostart.description()}) and is running now.`);
  }

  /** Serves this machine's own page on 127.0.0.1 until stopped, and opens it in the browser. */
  async open(signal: AbortSignal): Promise<void> {
    const store = openStore(this.dir);
    if (!store) throw new Error(`Couldn't open this machine's log (${storePath(this.dir)}). Use \`berti logs\`.`);
    let lastApi = this.savedConfig()?.api ?? (process.env.BERTO_API?.trim() || DEFAULT_API);
    let view: PairingView = { state: "idle" };
    let cancel: AbortController | null = null;
    const portal = await startPortal({
      store,
      ping: () => this.ping(store),
      connect: {
        start: async (api) => {
          if (view.state === "waiting") return view;
          const controller = new AbortController();
          const { api: clean, pairing, approved } = await this.pair(api, controller.signal);
          cancel = controller;
          lastApi = clean;
          view = {
            state: "waiting",
            api: clean,
            code: pairing.user_code,
            url: pairing.verification_url,
            expires_at: new Date(Date.now() + pairing.expires_in * 1000).toISOString(),
          };
          store.add("info", `Connecting from this page: approve code ${pairing.user_code} in Berto.`);
          approved.then(
            (done) => {
              const login = done.autostart
                ? `It starts at login (${done.autostart}).`
                : `It couldn't be set to start at login (${done.autostartError}); run \`berti run\`.`;
              view = {
                state: "connected",
                api: clean,
                message: `Approved by ${done.user} for ${done.workspace}. ${login}`,
              };
              store.add("info", `✓ Connected from this page: approved by ${done.user} for ${done.workspace}.`);
            },
            (error: Error) => {
              if (controller.signal.aborted) return;
              view = { state: "failed", api: clean, message: error.message };
              store.add("warn", `Connect failed: ${error.message}`);
            },
          );
          return view;
        },
        status: () => view,
        cancel: () => {
          if (view.state !== "waiting") return;
          cancel?.abort();
          view = { state: "cancelled", api: view.api, message: "Connecting was cancelled. Nothing was saved." };
          store.add("info", "Connecting from this page was cancelled.");
        },
      },
      disconnect: async () => {
        const { config, berto } = await this.forgetMachine();
        lastApi = config.api;
        view = { state: "idle" };
        const message = berto
          ? `Disconnected ${config.machine_name} here, but Berto wasn't told (${berto}). Remove it from My Machines in Berto.`
          : `Disconnected ${config.machine_name} from ${config.workspace}.`;
        store.add(berto ? "warn" : "info", `${message} (from this page)`);
        return { ok: true, message };
      },
      info: () => {
        const config = this.savedConfig();
        return {
          connected: Boolean(config),
          machine: config?.machine_name ?? hostname(),
          workspace: config?.workspace ?? "",
          user: config?.user ?? "",
          api: config?.api ?? "",
          default_api: lastApi,
          version: VERSION,
          node: process.versions.node,
          autostart: autostart.enabled() ? `On (${autostart.description()})` : "Off",
        };
      },
    });
    this.say("This machine's page (only this computer can open it):");
    this.say(`  ${portal.url}`);
    this.say();
    this.say(
      !this.noBrowser && openBrowser(portal.url)
        ? "Opened your browser. Press Ctrl+C to stop the page."
        : "Open the link above in your browser. Press Ctrl+C to stop the page.",
    );
    await new Promise<void>((resolve) => {
      if (signal.aborted) return resolve();
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
    await portal.close();
    store.close();
    this.say("Stopped the page.");
  }

  /** Asks Berto whether it accepts this machine, timed, and notes the answer in the log. */
  private async ping(store: Store): Promise<PingResult> {
    const config = this.savedConfig();
    const secret = config ? this.secrets.load(account(config.api)) : null;
    if (!config || !secret) {
      return { ok: false, state: "not_connected", ms: null, message: new NotConnectedError().message };
    }
    const started = performance.now();
    let result: PingResult;
    try {
      const { pausedReason } = await new ApiClient(config.api).checkMachine(secret.key);
      const ms = Math.round(performance.now() - started);
      result = pausedReason
        ? {
            ok: true,
            state: "paused",
            ms,
            message: `Berto answered in ${ms} ms. This machine is paused (${PAUSE_TEXT[pausedReason] ?? pausedReason}).`,
          }
        : { ok: true, state: "accepted", ms, message: `Berto answered in ${ms} ms. This machine is accepted.` };
    } catch (error) {
      const ms = Math.round(performance.now() - started);
      result =
        error instanceof UnauthorizedError
          ? {
              ok: true,
              state: "removed",
              ms,
              message: `Berto answered in ${ms} ms. This machine was removed from Berto.`,
            }
          : {
              ok: false,
              state: "unreachable",
              ms: null,
              message: `Couldn't reach Berto (${(error as Error).message}).`,
            };
    }
    store.add(result.state === "accepted" ? "info" : "warn", `Ping: ${result.message}`);
    return result;
  }

  logs(): void {
    const store = openStore(this.dir);
    const lines = store?.list({ limit: 100 }).lines ?? [];
    store?.close();
    if (lines.length) {
      const mark = { info: " ", warn: "!", error: "✗" };
      for (const line of lines.reverse()) {
        this.say(`${line.at.replace("T", " ").slice(0, 19)} ${mark[line.level]} ${line.message}`);
      }
      return;
    }
    const path = logPath(this.dir);
    if (!existsSync(path)) {
      this.say("No log yet.");
      return;
    }
    this.say(readFileSync(path, "utf8").trimEnd().split("\n").slice(-100).join("\n"));
  }
}

function openBrowser(link: string): boolean {
  const command =
    process.platform === "darwin"
      ? `open "${link}"`
      : process.platform === "win32"
        ? `rundll32 url.dll,FileProtocolHandler "${link}"`
        : `xdg-open "${link}"`;
  try {
    exec(command).on("error", () => {});
    return true;
  } catch {
    return false;
  }
}
