# AGENTS.md

Guidance for AI coding agents (Claude Code, Codex, Cursor) working in this repo. `CLAUDE.md` imports this file, so
there is one copy of the rules. The full picture of what Berti is, why it exists and where it is going is in
[`docs/DESIGN.md`](docs/DESIGN.md), and how the code is put together in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md);
read them before changing how the runner talks to Berto.

## What this is

Berti is a small Node.js CLI that connects a developer's computer to their [Berto](https://berto.ai) ticket
workspace. It pairs with a short code the developer approves in Berto, keeps its own API key in the system keyring,
starts at login and holds one outbound WebSocket (Action Cable) to Berto. Nothing listens on the computer, except the page `berti open` serves to that computer while it runs. Today it
only stays connected; sending tickets to it comes next (see "What's next" in the design doc).

The Berto server (Rails API + Next.js web app) lives in Berto's own **separate, private repo**.
This repo is only the CLI. Anything that changes the API contract must change there too.

## Working principles

1. **Ask, don't assume.** If intent is unclear, ask before writing code. Running unattended, pick the most
   reasonable reading, proceed, and say what you assumed.
2. **Simplest solution that works.** No flexibility that isn't needed yet. Two runtime dependencies (`ws`,
   `@napi-rs/keyring`); adding a third needs a reason.
3. **Don't touch unrelated code**, but point out problems you notice.
4. **Comment sparingly.** Only for a non-obvious "why", or one or two lines on a new function. Never restate the code.
5. **Messages are for people.** Every line the CLI prints is plain English a developer can act on: what happened and
   what to run next. No stack traces, no HTTP jargon unless it helps.

## Commands

```bash
nvm use                       # Node 22.13.0 from .nvmrc, also the minimum (engines); CI reads the same file
npm ci                        # install
npm test                      # build, then run every dist/*.test.js with node:test
npm run check                 # the CI gate: strict type check (src + scripts) and `biome ci`
npm run lint                  # Biome lint only
npm run format                # Biome format, writes files
npm run setup                 # build, pack and install this checkout globally as `berti`
npm start -- <command>        # build and run this checkout with .env loaded (cp .env.example .env first)
npm run diagram               # regenerate docs/how-it-works-{light,dark}.svg after editing the script (commit both)
```

A **Husky pre-push hook** (`.husky/pre-push`, installed by `npm ci` through `prepare`) runs the CI gate before
anything is pushed: the type check, `biome ci` (lint and format) and the tests. Any failure stops the push; formatting
problems are fixed with `npm run format` and a new commit. There is no pre-commit hook, on purpose. Don't bypass it
with `--no-verify` unless the person asks.

Always run `npm run check` and `npm test` before saying a change is done. CI runs the same two as
separate checks: **Type check and lint** once on Ubuntu, and the tests on macOS, Windows and Ubuntu with the Node version in `.nvmrc`
and the latest LTS. Every CI job reads `.nvmrc`, the same file `nvm use` reads, so local and CI never drift.

## Layout

| Path | What it does |
|---|---|
| `src/cli.ts` | Node version check, argument parsing and the command switch (`connect`, `run`, `status`, `disconnect`, `autostart`, `logs`, `update`, `version`) |
| `src/app.ts` | `App`: what each command does, the reconnect loop, every message the user sees |
| `src/api.ts` | `ApiClient` for the REST endpoints: start pairing, poll for the key, check or remove the machine |
| `src/cable.ts` | One Action Cable session: subscribe, heartbeat, and how it ended (`lost`, `paused`, `removed`, `rejected`) |
| `src/secret.ts` | `SecretStore`: key in the system keyring, else a 0600 `credentials` file |
| `src/config.ts` | `config.json` (never the key), the per-OS config folder, the log path |
| `src/autostart.ts` | LaunchAgent (macOS), Task Scheduler (Windows), systemd user unit (Linux) |
| `src/machine.ts` | Hashed hardware id, OS name and version, computer name |
| `src/backoff.ts` | Reconnect wait: 1 s doubling to 60 s, ±20 % |
| `src/after-install.ts` | What the package's `postinstall` does: after `npm install -g`, restart a connected machine's runner on the new copy |
| `src/store.ts` | `runner.db` (SQLite via `node:sqlite`): log lines now, the machine's settings later; 30 days / 100,000 lines |
| `src/portal.ts`, `src/portal-page.ts` | `berti open`: the machine's own page on 127.0.0.1 (one-time key → cookie, Host and Origin checks, CSP with a nonce) |
| `src/update.ts` | `berti update`: latest GitHub release, install with this Node's npm, restart the runner |
| `src/version.ts` | `VERSION` and `MIN_NODE` from `package.json`, version compare, the too-old-Node message |
| `src/*.test.ts` | Unit tests (`node:test`), built to `dist/` and run from there |
| `scripts/` | `install-local.mjs` (npm run setup), `run-tests.mjs`, `build-diagram.mjs`, `check-node.mjs` (`preinstall`) and `after-install.mjs` (`postinstall`), both shipped in the tarball |
| `docs/` | `DESIGN.md` and the animated README diagram (generated SVGs) |
| `.github/workflows/` | `ci.yml` (every push and PR), `release.yml` (on `v*` tags) |

## Conventions

- **TypeScript strict**, plus `noUncheckedIndexedAccess`, `noUnusedLocals/Parameters`, `noImplicitReturns`,
  `noFallthroughCasesInSwitch`, `noImplicitOverride`. ES modules, `NodeNext`, so relative imports end in `.js`.
- The `.mjs` scripts are type-checked too, through JSDoc (`tsconfig.scripts.json`).
- **Biome 2** does lint and format: 2 spaces, double quotes, line width 120. `console` is allowed only as
  `log`/`error`. Don't add ESLint or Prettier.
- **Editors:** `.vscode/` makes Biome the formatter and recommends the Biome (`biomejs.biome`) and EditorConfig
  extensions; without Biome installed, VS Code flags `editor.defaultFormatter` as "Value is not accepted".
- **LF line endings everywhere** (`.gitattributes`). Without it Windows checks out CRLF and `biome ci` fails there.
- Tests use `node:test` and `node:assert/strict`, no test framework. Inject fakes through constructor arguments
  (`SecretStore` takes a `KeyringApi`, `pollToken` takes a `Sleep`), never by patching modules.
- Node built-ins only where possible: `fetch`, `parseArgs`, `AbortSignal.timeout`.

## Gotchas

- **Never `npm publish`.** The package is `"private": true` on purpose; it ships as a GitHub release tarball
  (`npm install -g https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz`).
  `npm install -g github:…` does not work: global installs skip devDependencies, so `tsc` is missing at `prepare`.
- **Autostart must store absolute paths**: `process.execPath` and the realpath of `process.argv[1]`. Login items
  don't load nvm, so a bare `node` or `berti` would not be found at login.
- **macOS KeepAlive only on failure** (`SuccessfulExit` false): `run` exits 0 after the machine is removed and must
  not be restarted then. systemd uses `Restart=on-failure` for the same reason.
- **Two ways to send the key.** REST sends `X-API-Key`; the cable sends `Authorization: Bearer <key>` as a header.
  Never put the key in a URL or a log line.
- **`removed` can be missed** if the laptop was offline when someone removed it. Then the cable is refused, and
  `GET /api/v1/runner/machine` answering 401 is what tells the runner to forget its key. Keep that fallback.
- **Paused is not removed.** A blocked member or lost ticket access pauses the machine: keep the key, retry every
  5 minutes. Only `removed` (or a 401 on the check) deletes the key, settings and autostart.
- **npm only warns about `engines`**, so a too-old Node would still get installed. `scripts/check-node.mjs`
  (`preinstall`) stops the install and `cli.ts` stops every command; both read `engines.node`, so the minimum lives
  only in `package.json` (plus `.nvmrc`). It must use built-ins only: it runs before anything is installed.
- **`update` installs with the npm beside `process.execPath`**, not whatever `npm` is on PATH, so the update lands
  in the copy that is running, and it re-points autostart at that Node. On macOS, `launchctl bootout` returns before
  launchd lets go; `autostart.ts` waits and retries the bootstrap, or it fails with "Input/output error".
- **`postinstall` must do nothing outside a global install.** `npm ci` in a checkout runs it too, before `dist/`
  exists, and moving autostart onto a checkout would be wrong; it checks `npm_config_global` first, and
  `berti update` sets `BERTI_SKIP_RESTART` so its own restart isn't doubled. It never fails the install.
- **The local page's guards are its security; keep every one.** 127.0.0.1 only, a random port, a one-time key
  traded for an `HttpOnly; SameSite=Strict` cookie, a `Host` check (DNS rebinding), an `Origin` check (other sites),
  GET, except the actions (`/api/ping`, `/api/connect`, `/api/connect/cancel`, `/api/disconnect`), which are POSTs
  that need this page's `Origin` and, with a body, `Content-Type: application/json` (a plain form can't send it);
  `/api/disconnect` also needs `{"confirm":"disconnect"}`. A nonce CSP, and it runs only while `open` runs. `portal.test.ts` covers each. Messages go in with
  `textContent`, never `innerHTML`: log lines can hold anything.
- **`node:sqlite` is still marked experimental**, so `store.ts` loads it with Node's warning muted (it would land in
  every log). `runner.db` is created 0600 before SQLite opens it, and runs in WAL mode so `open` and `logs` read
  while `run` writes.
- **`npm --prefix` leaks into child npm calls** as `npm_config_prefix`; `install-local.mjs` strips it, or the
  global install lands inside the repo.
- **The README diagram animates with SMIL, not CSS.** GitHub shows it through `<img>`, where CSS animations don't
  run. Its first frame is the finished diagram, so a viewer that doesn't animate still shows everything. Edit
  `scripts/build-diagram.mjs`, not the SVGs.
- The config folder is `~/Library/Application Support/Berti`, `%APPDATA%\Berti` or `~/.config/Berti`. Tests must
  use a temp folder (`App` takes `configDir`), never the real one.

## Environment

Nothing secret is needed to build or test. The installed `berti` reads no `.env` file; `npm start` (this
checkout, built and run with `node --env-file=.env`) does, so copy `.env.example` to `.env` first. Variables:

| Variable | Used for |
|---|---|
| `BERTO_API` | Berto API address for `connect` when `--api` isn't given (default: Berto's production server) |
| `XDG_CONFIG_HOME` / `APPDATA` | Where the config folder goes on Linux / Windows (the OS defaults are fine) |

## Testing against a local Berto

Run the Berto backend from Berto's repo on port 3000 and the web app on 3001, with `ticket_management`
switched on for your organization, then:

```bash
cp .env.example .env                    # BERTO_API=http://localhost:3000
npm start -- connect --no-browser       # this checkout, without installing it
# or install it and pass the address:
npm run setup && berti connect --api http://localhost:3000 --no-browser
```

Both use your real config folder and keyring, so `disconnect` when you're done.

Approve the code on `http://localhost:3001/workspace/machines/approve`, then check `berti status` and
**My Machines** in Berto. `berti disconnect` cleans up. Don't leave a local machine connected to production.

## Git and releases

- Don't commit or push unless asked. Commit messages say what changed for the user, in plain words.
- Releasing: bump `version` in `package.json`, commit, tag `vX.Y.Z`, push the tag. `release.yml` checks the tag
  matches the version, runs the checks and tests, and attaches `berti.tgz` and `berti-X.Y.Z.tgz` to a
  GitHub release. Don't hand-upload tarballs.
