// Installs dependencies if needed, builds this package and installs it globally, so `berti` works from any folder.
import { execSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// `npm --prefix runner run setup` passes its prefix down; without this the global install lands in runner/.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => key.toLowerCase() !== "npm_config_prefix"),
);
/** @param {string} cmd */
const run = (cmd) => execSync(cmd, { cwd: root, env, stdio: ["ignore", "pipe", "inherit"] }).toString();

if (!existsSync(join(root, "node_modules"))) execSync("npm ci", { cwd: root, env, stdio: "inherit" });
run("npm run build");
const [packed] = JSON.parse(run("npm pack --json --silent"));
const tarball = join(root, packed.filename);
try {
  execSync(`npm install --global "${tarball}"`, { cwd: root, env, stdio: "inherit" });
} finally {
  rmSync(tarball, { force: true });
}
console.log(`\nInstalled berti ${packed.version}. Next: berti connect`);
