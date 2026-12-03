import { readFileSync } from "node:fs";

const pkg: { version?: string; engines?: { node?: string } } = (() => {
  try {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  } catch {
    return {};
  }
})();

/** This package's version, from package.json one folder above dist/. */
export const VERSION: string = pkg.version ?? "0.0.0";

/** The oldest Node this runner supports, from package.json's engines (">=22.13.0"). */
export const MIN_NODE: string = pkg.engines?.node?.replace(/^>=\s*/, "") ?? "22.13.0";

export const INSTALL_URL = "https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz";

/** -1, 0 or 1 comparing "major.minor.patch" versions; a leading "v" and missing parts are fine. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.replace(/^v/, "").split(/[.-]/).slice(0, 3).map(Number);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i++) {
    const diff = (x[i] || 0) - (y[i] || 0);
    if (diff !== 0) return Math.sign(diff);
  }
  return 0;
}

/** What to tell someone running an older Node, with the commands that fix it on their system. */
export function nodeTooOldMessage(current: string, platform: NodeJS.Platform = process.platform): string {
  const major = MIN_NODE.split(".")[0];
  const switchNode =
    platform === "win32"
      ? `  nvm install ${MIN_NODE}\n  nvm use ${MIN_NODE}\n`
      : `  nvm install ${major}\n  nvm alias default ${major}\n`;
  return `Berti needs Node.js ${MIN_NODE} or newer, and this is Node ${current.replace(/^v/, "")}.
Switch Node, then install Berti again:
${switchNode}  npm install -g ${INSTALL_URL}
`;
}
