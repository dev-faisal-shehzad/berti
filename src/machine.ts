import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import os from "node:os";

export type OsName = "macos" | "windows" | "linux";

function run(cmd: string, args: string[]): string {
  return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
}

function platformId(): string {
  if (process.platform === "darwin") {
    const match = run("ioreg", ["-rd1", "-c", "IOPlatformExpertDevice"]).match(/"IOPlatformUUID" = "([^"]+)"/);
    if (match?.[1]) return match[1];
    throw new Error("IOPlatformUUID not found");
  }
  if (process.platform === "win32") {
    const out = run("reg", ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"]);
    const last = out.trim().split(/\s+/).pop();
    if (last) return last;
    throw new Error("MachineGuid not found");
  }
  for (const path of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) {
    try {
      const id = readFileSync(path, "utf8").trim();
      if (id) return id;
    } catch {
      // try the next one
    }
  }
  throw new Error("machine-id not found");
}

/** A stable id for this computer and OS account: SHA-256 of the OS machine id and the user name. */
export function machineId(): string {
  let user = "unknown";
  try {
    user = os.userInfo().username || user;
  } catch {
    // keep "unknown"
  }
  return createHash("sha256").update(`${platformId().trim()}:${user}`).digest("hex");
}

export function osName(): OsName {
  if (process.platform === "darwin") return "macos";
  if (process.platform === "win32") return "windows";
  return "linux";
}

/** A short version such as "15.1" or "Ubuntu 24.04"; empty when unknown. */
export function osVersion(): string {
  try {
    if (process.platform === "darwin") return run("sw_vers", ["-productVersion"]).trim();
    if (process.platform === "win32") return os.release();
    const pretty = readFileSync("/etc/os-release", "utf8").match(/^PRETTY_NAME="?([^"\n]+)"?/m);
    return pretty?.[1] ?? os.release();
  } catch {
    return "";
  }
}

/** The computer's own name, used as the machine's first name in Berto. */
export function hostname(): string {
  if (process.platform === "darwin") {
    try {
      const name = run("scutil", ["--get", "ComputerName"]).trim();
      if (name) return name;
    } catch {
      // fall back to the host name
    }
  }
  return os.hostname();
}
