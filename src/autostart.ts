import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { dirname, join } from "node:path";

/** What autostart runs: the node that is running now, and this runner's own script. */
export interface Launch {
  node: string;
  script: string;
  logPath: string;
}

const LABEL = "ai.berti";
const TASK = "Berti";
const UNIT = "berti.service";

function quiet(cmd: string, args: string[]) {
  try {
    execFileSync(cmd, args, { stdio: "ignore", windowsHide: true });
    return true;
  } catch {
    return false;
  }
}

function loud(cmd: string, args: string[]) {
  try {
    execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  } catch (error) {
    const err = error as { stderr?: Buffer; message: string };
    throw new Error(`${cmd} ${args[0]}: ${err.stderr?.toString().trim() || err.message}`);
  }
}

const pause = (ms: number) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** Swaps in the LaunchAgent at path. bootout returns before launchd lets go, so wait, and retry the bootstrap. */
function reloadLaunchAgent(path: string) {
  const service = `${domain()}/${LABEL}`;
  quiet("launchctl", ["bootout", service]);
  for (let i = 0; i < 50 && quiet("launchctl", ["print", service]); i++) pause(100);
  for (let attempt = 1; ; attempt++) {
    try {
      loud("launchctl", ["bootstrap", domain(), path]);
      return;
    } catch (error) {
      if (attempt === 5) throw error;
      pause(500);
    }
  }
}

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const plistPath = () => join(os.homedir(), "Library", "LaunchAgents", `${LABEL}.plist`);
const unitPath = () => join(process.env.XDG_CONFIG_HOME || join(os.homedir(), ".config"), "systemd", "user", UNIT);
const domain = () => `gui/${process.getuid?.() ?? 0}`;

/** How the runner starts with the system, in words. */
export function description(): string {
  if (process.platform === "darwin") return "a LaunchAgent";
  if (process.platform === "win32") return "a Task Scheduler task at sign-in";
  return "a systemd user service";
}

/** Starts the runner now and at every login. */
export function enable(launch: Launch): void {
  if (process.platform === "darwin") {
    const path = plistPath();
    mkdirSync(dirname(path), { recursive: true });
    // KeepAlive only on failure: `run` exits 0 once the machine is removed, and must not be restarted then.
    writeFileSync(
      path,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${LABEL}</string>
  <key>ProgramArguments</key><array><string>${xml(launch.node)}</string><string>${xml(launch.script)}</string><string>run</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>StandardOutPath</key><string>${xml(launch.logPath)}</string>
  <key>StandardErrorPath</key><string>${xml(launch.logPath)}</string>
</dict>
</plist>
`,
    );
    reloadLaunchAgent(path);
    return;
  }
  if (process.platform === "win32") {
    loud("schtasks", [
      "/Create",
      "/TN",
      TASK,
      "/SC",
      "ONLOGON",
      "/TR",
      `"${launch.node}" "${launch.script}" run`,
      "/F",
    ]);
    spawn(launch.node, [launch.script, "run"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
    return;
  }
  const path = unitPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    `[Unit]
Description=Berti
After=network-online.target

[Service]
ExecStart="${launch.node}" "${launch.script}" run
Restart=on-failure
RestartSec=5

[Install]
WantedBy=default.target
`,
  );
  quiet("systemctl", ["--user", "daemon-reload"]);
  loud("systemctl", ["--user", "enable", "--now", UNIT]);
}

/**
 * Points autostart at launch (the Node and copy that just updated, which may differ from the one it had) and
 * restarts the background runner on it. runningPid is the old runner's, if known.
 */
export function restart(launch: Launch, runningPid: number | null): void {
  if (process.platform === "win32") {
    // The runner `connect` starts isn't a scheduled-task run, so /End alone wouldn't stop it.
    if (runningPid) {
      try {
        process.kill(runningPid);
      } catch {
        // already gone
      }
    }
    quiet("schtasks", ["/End", "/TN", TASK]);
  }
  enable(launch);
  if (process.platform === "linux") loud("systemctl", ["--user", "restart", UNIT]);
}

/** Stops starting at login and stops a running background runner. */
export function disable(): void {
  if (process.platform === "darwin") {
    quiet("launchctl", ["bootout", `${domain()}/${LABEL}`]);
    rmSync(plistPath(), { force: true });
    return;
  }
  if (process.platform === "win32") {
    quiet("schtasks", ["/End", "/TN", TASK]);
    quiet("schtasks", ["/Delete", "/TN", TASK, "/F"]);
    return;
  }
  quiet("systemctl", ["--user", "disable", "--now", UNIT]);
  rmSync(unitPath(), { force: true });
  quiet("systemctl", ["--user", "daemon-reload"]);
}

export function enabled(): boolean {
  if (process.platform === "darwin") return existsSync(plistPath());
  if (process.platform === "win32") return quiet("schtasks", ["/Query", "/TN", TASK]);
  return existsSync(unitPath());
}
