import { realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { configDir, loadConfig, pidPath } from "./config.js";
import { restartIfRunning, SKIP_RESTART_ENV } from "./update.js";

export type AfterInstallResult = "restarted" | "autostart off" | "not connected" | "skipped";

/** What the package's postinstall does: after a global install, restart a connected machine's runner on this copy. */
export function afterInstall(
  env: Record<string, string | undefined>,
  deps: { connected: () => boolean; restart: () => boolean },
): AfterInstallResult {
  if (env.npm_config_global !== "true" || env[SKIP_RESTART_ENV]) return "skipped";
  if (!deps.connected()) return "not connected";
  return deps.restart() ? "restarted" : "autostart off";
}

/** The real thing, run by scripts/after-install.mjs from the installed package. */
export function runAfterInstall(): AfterInstallResult {
  const dir = configDir();
  return afterInstall(process.env, {
    connected: () => {
      try {
        loadConfig(dir);
        return true;
      } catch {
        return false;
      }
    },
    restart: () =>
      restartIfRunning(
        {
          node: process.execPath,
          script: realpathSync(fileURLToPath(new URL("./cli.js", import.meta.url))),
          logPath: join(dir, "launchd.log"),
        },
        pidPath(dir),
      ),
  });
}
