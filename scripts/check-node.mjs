// Runs before install (npm `preinstall`). npm only warns about `engines`, so a too-old Node would still get a runner
// that can't work; this stops the install with the commands that fix it. Built-ins only: nothing is installed yet.
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const min = String(pkg.engines?.node ?? "").replace(/^>=\s*/, "") || "22.13.0";
const current = process.versions.node;

/** @param {string} v */
const parts = (v) => v.split(".").map(Number);
const [have, need] = [parts(current), parts(min)];
let tooOld = false;
for (let i = 0; i < 3; i++) {
  const diff = (have[i] || 0) - (need[i] || 0);
  if (diff !== 0) {
    tooOld = diff < 0;
    break;
  }
}

if (tooOld && process.argv.includes("--checkout")) {
  console.error(`
This repo needs Node.js ${min} or newer, and this terminal is on Node ${current}.
Run \`nvm use\` in this folder (it reads .nvmrc), then try again.
`);
  process.exit(1);
}

if (tooOld) {
  const major = min.split(".")[0];
  const fix =
    process.platform === "win32"
      ? `  nvm install ${min}\n  nvm use ${min}`
      : `  nvm install ${major}\n  nvm alias default ${major}`;
  console.error(`
Berti needs Node.js ${min} or newer, and this is Node ${current}. Nothing was installed.
Switch Node, then run the same install command again:
${fix}
`);
  process.exit(1);
}
