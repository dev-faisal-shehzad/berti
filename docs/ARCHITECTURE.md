# Architecture

How Berti's code is put together: the modules, how they depend on each other, what runs when, and where to
make a change. For **why** it works this way, the protocol from Berto's side and the roadmap, see
[`DESIGN.md`](DESIGN.md).

## At a glance

- One Node.js process, ES modules, TypeScript compiled to `dist/` by `tsc`. No bundler.
- Two runtime dependencies: `ws` (the WebSocket) and `@napi-rs/keyring` (the system keyring). Everything else is
  Node built-ins: `fetch`, `parseArgs`, `AbortSignal`, `node:crypto`, `node:child_process`.
- Two long-lived states: **connecting** (`connect`, a few minutes at most) and **running** (`run`, for as long as
  the computer is on). Every other command reads local state, maybe asks Berto once, and exits.
- What crosses the network is the Berto API (HTTPS for pairing and checks, one WebSocket for the live line) and,
  only for `update`, GitHub's latest-release API and the release tarball. Nothing listens on the computer except `berti open`'s page, on 127.0.0.1, while that command runs.

## Modules

```
                         cli.ts
                           │  parses argv, picks the command
                           ▼
                         app.ts  ── App: every command, the reconnect loop, all user-facing text
        ┌───────────┬──────┼───────────┬────────────┬────────────┬───────────┐
        ▼           ▼      ▼           ▼            ▼            ▼           ▼
     api.ts     cable.ts  secret.ts  config.ts  autostart.ts  machine.ts  backoff.ts
     REST       WebSocket keyring /  config.json LaunchAgent / hardware id 1 s → 60 s
     (fetch)    (ws)      file       + log path  schtasks /    OS, name    ±20 %
                          (@napi-rs/            systemd
                           keyring)
                                         update.ts ── latest GitHub release, npm install, restart
                                         version.ts ── VERSION and MIN_NODE from package.json
```

| Module | Owns | Depends on |
|---|---|---|
| `cli.ts` | The executable (`bin`): refuses a Node older than `MIN_NODE`, argv, `--api` / `BERTO_API`, SIGINT/SIGTERM → `AbortController`, exit codes | `app`, `config`, `version` |
| `app.ts` | `App`: `connect`, `run`, `status`, `disconnect`, `autostart`, `logs`, `open`, `update`; the reconnect loop; `pair` and `forgetMachine`, shared by the commands and the page; every message printed or logged | all the modules below |
| `api.ts` | `ApiClient`: `startPairing`, `pollToken`, `checkMachine`, `removeMachine`; the response envelope; `ExpiredError`, `DeniedError`, `UnauthorizedError`; `sleep` | `fetch` |
| `cable.ts` | `session()`: one Action Cable connection from open to end, returned as an `Outcome` | `ws` |
| `secret.ts` | `SecretStore`: save / load / delete the key; the `KeyringApi` seam | `@napi-rs/keyring`, `fs` |
| `config.ts` | `Config` (`config.json`), `configDir()`, `account()` (keyring account = API host), `logPath()`, `pidPath()` | `fs`, `os` |
| `autostart.ts` | `enable`, `restart`, `disable`, `enabled`, `description` per system | `child_process` (`launchctl`, `schtasks`, `systemctl`), `fs` |
| `machine.ts` | `machineId()` (SHA-256 of OS machine id + user), `osName`, `osVersion`, `hostname` | `child_process`, `crypto`, `fs`, `os` |
| `backoff.ts` | `Backoff`: next wait, reset | nothing |
| `after-install.ts` | `afterInstall` (when the postinstall may restart) and `runAfterInstall` | `config`, `update` |
| `store.ts` | `Store` over `runner.db`: `add`, `list` (pages, levels, words, time range), `lastStartingWith`, `counts`, `prune` | `node:sqlite`, `fs` |
| `portal.ts` | `startPortal`: the local page's HTTP server, its guards and routes (`/api/info`, `/api/logs`, `/api/ping`, `/api/connect`, `/api/connect/cancel`, `/api/disconnect`); `portal-page.ts` is the page (HTML, CSS and script inline, nothing from the internet) | `http`, `crypto`, `store` |
| `update.ts` | `Updater` (the seam tests fake): `latestRelease`, `npmCli` (the npm beside the running Node), `installTarball`, `systemUpdater` | `fetch`, `child_process`, `autostart` |
| `version.ts` | `VERSION` and `MIN_NODE` from `package.json`, `compareVersions`, `nodeTooOldMessage` | `fs` |

Rules the layout keeps:

- **Only `app.ts` writes to the user.** Lower modules throw errors or return values; `App` decides the wording. A
  new message goes in `app.ts`.
- **Only `api.ts` and `cable.ts` talk to Berto**, and neither knows about files, the keyring or autostart.
  `update.ts` talks only to GitHub.
- **Only `secret.ts` touches the key's storage**, and the key never goes into `config.json` or the log.
- **Nothing reads the real config folder in tests.** `App` takes `configDir`; `SecretStore` takes a `KeyringApi`;
  `pollToken` takes a `Sleep`; `session()` takes the URL and its timings.

## What runs when

### `berti connect`

```
cli ─▶ App.connect(api)
        ├─ config.loadConfig ─────────────── already connected? refuse ("disconnect first")
        ├─ validate the address (http/https URL)
        ├─ machine.* ─────────────────────── hardware id, name, OS, version, arch
        ├─ ApiClient.startPairing ────────── POST /api/v1/runner/pairings → device_code, user_code, url
        ├─ print code + url, open the browser (unless --no-browser)
        ├─ ApiClient.pollToken ───────────── POST …/pairings/token every `interval` s until 200 / 403 / 410
        ├─ SecretStore.save ──────────────── keyring, else 0600 file  → "keyring" | "file"
        ├─ config.saveConfig ─────────────── config.json (no key)
        └─ autostart.enable ──────────────── absolute node path + realpath of the script, starts it now
```

### `berti run` (started by autostart)

```
App.run(signal)
  load config + key (missing key → error telling the user to disconnect and connect again)
  loop until stopped:
    outcome = cable.session(wss://<api>/cable, Bearer key)
       open → subscribe RunnerChannel → confirm → onConnected (backoff.reset) → heartbeat every 30 s
       ends as one of:
         lost      network error, close, no frame for 10 s, HTTP 5xx on upgrade
         paused    {type: "paused", reason}
         removed   {type: "removed"}
         rejected  HTTP 401/403/404 on upgrade, reject_subscription, disconnect "unauthorized"
    lost     → wait backoff.next()  (1 s, 2 s, 4 s … 60 s, ±20 %)
    paused   → log the reason, wait 5 minutes
    removed  → forget(): delete key, config.json, autostart; return (exit 0)
    rejected → ApiClient.checkMachine
                 200 + paused_reason → wait 5 minutes
                 401 / 403           → forget(); return
                 otherwise           → wait backoff.next()
  SIGINT / SIGTERM aborts the signal: the session closes, the sleep rejects, "Stopped." is logged
```

The loop holds no state besides the `Backoff`. Every session starts from the saved key and config, so a restart
(crash, reboot, autostart) needs nothing special.

### The other commands

| Command | Reads | Asks Berto | Changes |
|---|---|---|---|
| `status` | config, key, autostart | `GET /api/v1/runner/machine` | nothing |
| `disconnect` | config, key | `DELETE /api/v1/runner/machine` (a failure only prints a hint) | removes autostart, key, config |
| `autostart on\|off` | config | no | adds or removes the login item |
| `logs` | `runner.db` (older `runner.log` if the store is empty) | no | nothing |
| `open` | `runner.db`, config, key | for **Ping Berto**, **Connect** (pairing, as `connect`) and **Disconnect** (as `disconnect`) | serves the machine's page on 127.0.0.1 until Ctrl+C; Connect and Disconnect change config, key and autostart exactly as the commands do |
| `update` | GitHub's latest release, config, autostart, `runner.pid` | no | installs the release with this Node's npm; if connected, points autostart at this Node and restarts the runner |
| `version` | `package.json` | no | nothing |

### `berti update`

```
cli ─▶ App.update()
        ├─ update.latestRelease ──────────── GET api.github.com/…/releases/latest → version, berti-X.Y.Z.tgz
        ├─ not newer than VERSION? ───────── "… is the latest version", stop
        ├─ update.installTarball ─────────── <node> <its npm-cli.js> install --global <tarball>
        │                                     (the npm beside process.execPath, so it lands where this copy lives;
        │                                      the package's preinstall refuses a Node older than MIN_NODE)
        └─ connected and autostart on? ───── autostart.restart(launch, runner.pid)
                                              macOS: rewrite the plist, bootout, wait, bootstrap
                                              Windows: kill the old pid, end the task, recreate it, start it
                                              Linux: rewrite the unit, systemctl restart
```

A plain `npm install -g` does the last step too: the package's `postinstall`
(`scripts/after-install.mjs` → `after-install.ts`) restarts a connected machine's runner on the new copy when
autostart is on. It skips installs inside a checkout (`npm_config_global` unset) and installs made by `update`
(`BERTI_SKIP_RESTART`), and only prints on failure.

`run` writes its process id to `runner.pid` while it runs (removed on exit if still its own), because on Windows
the runner `connect` starts isn't a scheduled-task run and `schtasks /End` can't stop it.

## The session state machine

`cable.ts` turns Action Cable's frames into one of four outcomes. Inside a session:

```
          ┌────────┐  open   ┌─────────────┐ confirm_subscription ┌───────────┐
start ──▶ │connecting│──────▶│ subscribing │─────────────────────▶│ connected │──┐ heartbeat
          └────────┘         └─────────────┘                      └───────────┘◀─┘ every 30 s
              │                    │                                   │
              │ 401/403/404        │ reject_subscription               │ message.type = removed ─▶ removed
              │ ─▶ rejected        │ ─▶ rejected                       │ message.type = paused  ─▶ paused
              │ error / 5xx        │ no frame for 10 s ─▶ lost         │ disconnect unauthorized ─▶ rejected
              └──▶ lost            └──▶ lost                           │ close / error / silence ─▶ lost
```

`finish()` runs once per session: it clears the timers, drops the listeners, terminates the socket and resolves
the promise. Any frame (including Action Cable's pings every 3 s) resets the 10 s silence timer.

## Data on disk

| What | Where | Written by | Format |
|---|---|---|---|
| Settings | `<config dir>/config.json` | `config.saveConfig` | JSON: `api`, `machine_id`, `machine_name`, `workspace`, `user` (0600, folder 0700) |
| Key | keyring `ai.berti` / `<api host>` | `SecretStore.save` | the raw key |
| Key fallback | `<config dir>/credentials` | `SecretStore.save` | the raw key, 0600, written atomically (tmp + rename) |
| Log | `<config dir>/runner.db` (+ `-wal`, `-shm`) | `App.logger` → `Store.add` | SQLite table `logs` (id, at, level, message), 0600, 30 days / 100,000 lines |
| Log fallback | `<config dir>/runner.log`, `.1` | `App.logger` when SQLite can't open | `YYYY-MM-DD HH:MM:SS line`, rotated at 5 MB |
| macOS launchd output | `<config dir>/launchd.log` | launchd | stdout/stderr of `run` |
| Running runner's pid | `<config dir>/runner.pid` | `App.run` | the process id, while `run` runs |
| Login item | `~/Library/LaunchAgents/ai.berti.plist` · Task "Berti" · `~/.config/systemd/user/berti.service` | `autostart.enable` | per system |

`<config dir>` is `~/Library/Application Support/Berti`, `%APPDATA%\Berti` or `$XDG_CONFIG_HOME/Berti`
(`~/.config/Berti`).

## Errors

- Network and HTTP problems become `Error`s with a sentence a person can act on ("Couldn't reach Berto at …",
  "Berto answered 422: …"). Three typed errors drive control flow: `ExpiredError` and `DeniedError` end pairing,
  `UnauthorizedError` means the machine was removed.
- `cli.ts` prints `error.message` (never a stack) and exits 1; an unknown command exits 2.
- Inside `run`, nothing throws out of the loop for network trouble: every failure is an `Outcome` and a wait.
- Best-effort steps never block the main one: a failed log write keeps running, a failed autostart during `connect`
  leaves the machine connected and says to use `run`, a failed `DELETE` during `disconnect` still cleans up locally
  and says to remove it in Berto.

## Tests

Each `src/x.ts` has its tests in `src/x.test.ts`, compiled with the rest and run from `dist/` by
`scripts/run-tests.mjs` (`node --test`). The published tarball leaves them out (`"!dist/**/*.test.js"`).

| File | Covers | How |
|---|---|---|
| `api.test.ts` | pairing request shape, polling through pending / slow_down, expired, denied, `X-API-Key` on checks | a local HTTP server, a fake `Sleep` |
| `cable.test.ts` | subscribe + heartbeat, removed, paused with reason, silence → lost, refused key, unauthorized disconnect | a local `ws` server speaking Action Cable |
| `secret.test.ts` | keyring path, file fallback with 0600 | a fake `KeyringApi`, temp folder |
| `app.test.ts` | `connect` refuses when already connected | temp config folder |
| `backoff.test.ts` | bounds and jitter | — |
| `machine.test.ts` | hardware id is stable hex SHA-256 | the real machine |

`autostart.ts` is not unit-tested (it would change the developer's login items); CI covers it by installing the
packed tarball on all three systems, and it is checked by hand on each system before a release.

## Build, check and release

```
src/*.ts ──tsc (tsconfig.json, strict)──▶ dist/*.js ──npm pack──▶ berti-X.Y.Z.tgz ──▶ GitHub release
scripts/*.mjs ──tsc --noEmit (tsconfig.scripts.json, JSDoc)
everything ──biome ci (lint + format)
```

- `npm run check` = both type checks + `biome ci`. `npm test` = build + tests. CI runs the check once
  (Ubuntu, Node from `.nvmrc`) as its own **Type check and lint** job, and the tests on macOS, Windows and Ubuntu ×
  (Node from `.nvmrc`, latest LTS), each then installing the packed tarball and running `berti version`.
- `prepare` builds `dist/` when installing from a checkout (`npm ci`); the tarball already holds `dist/`, so an
  install from a release builds nothing.
- Tagging `vX.Y.Z` runs `release.yml`, which attaches the tarball under both its versioned name and the fixed
  `berti.tgz` that the install command's `releases/latest/download/` URL points at.

## Where to make a change

| Change | Touch |
|---|---|
| A new command | `cli.ts` (switch + usage), a method on `App`, its test |
| Different wording | `app.ts` only (and `docs/` / README if they quote it) |
| A new message from Berto on the live line | `cable.ts` (new `OutcomeKind` or handling), `App.run`, `cable.test.ts`; the Berto side in its own repo |
| A new REST endpoint | `ApiClient` in `api.ts`, `api.test.ts` |
| Key storage | `secret.ts` behind `KeyringApi`, `secret.test.ts` |
| Login items | `autostart.ts`; test by hand on that system (`autostart on`, then `update` from an older build) |
| Minimum Node.js | `engines.node` in `package.json` only: `version.ts` (runtime) and `scripts/check-node.mjs` (install) read it; also `.nvmrc` and the README |
| Timings | `cable.ts` (heartbeat 30 s, silence 10 s), `backoff.ts` (1–60 s), `app.ts` (`PAUSE_RETRY_MS` 5 min); keep them in step with Berto's 90 s online window |
| The README diagram | `scripts/build-diagram.mjs`, then `npm run diagram` and commit both SVGs |

The next big piece, running work sent from Berto (see [What's next](DESIGN.md#14-whats-next)), will most likely
add a `jobs` module beside `cable.ts`: the session hands job messages to it, and it reports progress back over the
same channel. `App.run` stays the owner of the connection.
