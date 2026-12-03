// Runs every compiled test file. Node 20 takes no globs and Windows shells don't expand them, so list the files here.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const files = readdirSync(dist)
  .filter((name) => name.endsWith(".test.js"))
  .map((name) => join(dist, name));
const { status } = spawnSync(process.execPath, ["--test", ...files], { stdio: "inherit" });
process.exit(status ?? 1);
