#!/usr/bin/env node
import { parseArgs } from "node:util";
import { App, DEFAULT_API } from "./app.js";
import { configDir } from "./config.js";
import { compareVersions, MIN_NODE, nodeTooOldMessage, VERSION } from "./version.js";

const USAGE = `Berti connects this computer to your Berto ticket workspace.

Usage:
  berti connect [--api URL] [--no-browser]
                                     Connect this machine (shows a code to approve in Berto)
  berti run                   Stay connected (started for you at login)
  berti status                Show what this machine is connected to
  berti disconnect            Remove this machine from Berto and forget its key
  berti autostart on|off      Start, or stop starting, at login
  berti logs                  Show the latest log lines
  berti open [--no-browser]   Open this machine's page (logs) in your browser
  berti update                Install the newest version and restart the runner on it
  berti version               Show the version
`;

async function main() {
  if (compareVersions(process.versions.node, MIN_NODE) < 0) {
    process.stderr.write(nodeTooOldMessage(process.versions.node));
    process.exitCode = 1;
    return;
  }
  const [command, ...rest] = process.argv.slice(2);
  const write = (text: string) => process.stdout.write(text);
  const stop = new AbortController();
  for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => stop.abort());

  switch (command) {
    case "connect": {
      const { values } = parseArgs({
        args: rest,
        options: { api: { type: "string" }, "no-browser": { type: "boolean" } },
      });
      const api = values.api ?? process.env.BERTO_API?.trim() ?? DEFAULT_API;
      await new App({ configDir: configDir(), write, noBrowser: values["no-browser"] }).connect(api);
      return;
    }
    case "run":
      return new App({ configDir: configDir(), write }).run(stop.signal);
    case "status":
      return new App({ configDir: configDir(), write }).status();
    case "disconnect":
      return new App({ configDir: configDir(), write }).disconnect();
    case "autostart":
      return new App({ configDir: configDir(), write }).autostart(rest[0]);
    case "logs":
      return new App({ configDir: configDir(), write }).logs();
    case "open": {
      const { values } = parseArgs({ args: rest, options: { "no-browser": { type: "boolean" } } });
      return new App({ configDir: configDir(), write, noBrowser: values["no-browser"] }).open(stop.signal);
    }
    case "update":
      return new App({ configDir: configDir(), write }).update();
    case "version":
    case "--version":
    case "-v":
      write(`berti ${VERSION} (Node ${process.versions.node}, ${process.platform}/${process.arch})\n`);
      return;
    case undefined:
    case "help":
    case "--help":
    case "-h":
      write(USAGE);
      return;
    default:
      process.stderr.write(`Unknown command "${command}".\n\n${USAGE}`);
      process.exitCode = 2;
  }
}

main().then(
  () => process.exit(process.exitCode ?? 0),
  (error: Error) => {
    process.stderr.write(`${error.message}\n`);
    process.exit(1);
  },
);
