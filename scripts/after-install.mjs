// The package's `postinstall`: after `npm install -g`, restarts a connected machine's background runner on the copy
// just installed, so nobody has to run `berti autostart on`. Never fails the install.
// Inside a checkout (`npm ci`) it does nothing: dist/ may not exist yet, and autostart must not move to a checkout.
if (process.env.npm_config_global === "true") {
  try {
    const { runAfterInstall } = await import(new URL("../dist/after-install.js", import.meta.url).href);
    if (runAfterInstall() === "restarted") console.log("Berti: restarted the background runner on this version.");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    console.error(`Berti: couldn't restart the background runner (${reason}).`);
    console.error("Run `berti autostart on` to restart it.");
  }
}
