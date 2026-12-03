import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { posix, win32 } from "node:path";
import * as autostart from "./autostart.js";
import { INSTALL_URL, VERSION } from "./version.js";

/** Set while `berti update` installs, so the package's postinstall leaves the restart to it. */
export const SKIP_RESTART_ENV = "BERTI_SKIP_RESTART";

const LATEST_RELEASE = "https://api.github.com/repos/dev-faisal-shehzad/berti/releases/latest";

export interface Release {
  version: string;
  tarball: string;
}

/** What `berti update` needs from the outside world; tests pass a fake. */
export interface Updater {
  latest(): Promise<Release>;
  install(tarball: string): void;
  /** Restarts the background runner on the new code; false when autostart is off. */
  restart(): boolean;
}

/** The newest GitHub release and its versioned tarball. */
export async function latestRelease(fetchImpl: typeof fetch = fetch): Promise<Release> {
  let res: Response;
  try {
    res = await fetchImpl(LATEST_RELEASE, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": `berti/${VERSION}` },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (error) {
    throw new Error(`Couldn't reach GitHub to check for updates (${(error as Error).message}).`);
  }
  if (res.status === 403 || res.status === 429) {
    throw new Error(
      `GitHub is limiting requests from this network. Try again in an hour, or update by hand:\n  npm install -g ${INSTALL_URL}`,
    );
  }
  if (!res.ok) throw new Error(`GitHub answered ${res.status} when checking for updates.`);
  const body = (await res.json()) as { tag_name?: string; assets?: { name: string; browser_download_url: string }[] };
  const version = (body.tag_name ?? "").replace(/^v/, "");
  const assets = body.assets ?? [];
  const asset = assets.find((a) => a.name === `berti-${version}.tgz`) ?? assets.find((a) => a.name === "berti.tgz");
  if (!version || !asset) throw new Error(`The latest release (${body.tag_name ?? "unknown"}) has no berti package.`);
  return { version, tarball: asset.browser_download_url };
}

/** npm's own script for the Node running now, so the update lands where this runner is installed. */
export function npmCli(
  execPath: string,
  platform: NodeJS.Platform,
  exists: (path: string) => boolean = existsSync,
): string | null {
  const path = platform === "win32" ? win32 : posix;
  const bin = path.dirname(execPath);
  const cli =
    platform === "win32"
      ? path.join(bin, "node_modules", "npm", "bin", "npm-cli.js")
      : path.join(bin, "..", "lib", "node_modules", "npm", "bin", "npm-cli.js");
  return exists(cli) ? cli : null;
}

export function installTarball(tarball: string): void {
  const cli = npmCli(process.execPath, process.platform);
  if (!cli) {
    throw new Error(
      `Couldn't find npm next to Node (${process.execPath}). Update by hand:\n  npm install -g ${tarball}`,
    );
  }
  // When run through `npm start`, npm_config_prefix would point the global install at the checkout.
  const env = {
    ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== "npm_config_prefix")),
    [SKIP_RESTART_ENV]: "1",
  };
  const result = spawnSync(process.execPath, [cli, "install", "--global", tarball], {
    env,
    encoding: "utf8",
    windowsHide: true,
  });
  if (result.status !== 0) {
    const detail = (result.stderr || result.error?.message || "").trim().split("\n").slice(-8).join("\n");
    throw new Error(`npm couldn't install the update:\n${detail}`);
  }
}

/** The real thing: GitHub, this Node's npm, and the system's autostart. */
export function systemUpdater(launch: () => autostart.Launch, pidFile: string): Updater {
  return {
    latest: () => latestRelease(),
    install: installTarball,
    restart: () => restartIfRunning(launch(), pidFile),
  };
}

/** Restarts the background runner on launch when autostart is on; false when it's off. */
export function restartIfRunning(launch: autostart.Launch, pidFile: string): boolean {
  if (!autostart.enabled()) return false;
  autostart.restart(launch, readPid(pidFile));
  return true;
}

function readPid(file: string): number | null {
  try {
    const pid = Number(readFileSync(file, "utf8").trim());
    return Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}
