<img src="docs/berti-icon.svg" width="80" height="80" alt="Berti's icon, a friendly bot">

# Berti

[![CI](https://github.com/dev-faisal-shehzad/berti/actions/workflows/ci.yml/badge.svg)](https://github.com/dev-faisal-shehzad/berti/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/dev-faisal-shehzad/berti)](https://github.com/dev-faisal-shehzad/berti/releases)
[![Biome](https://img.shields.io/badge/lint-Biome-60A5FA?logo=biome&logoColor=white)](https://biomejs.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Connect your computer to your [Berto](https://berto.ai) ticket workspace. Berti keeps a secure connection open
from your machine to Berto, so Berto can send ticket work to it. There's nothing to expose on your network and no
tunnel to set up: the runner dials out, the same way your browser does.

## Requirements

- [![Node.js](https://img.shields.io/badge/Node.js-22.13%2B-5FA04E?logo=nodedotjs&logoColor=white)](#install-nodejs)
- ![npm](https://img.shields.io/badge/npm-comes%20with%20Node.js-CB3837?logo=npm&logoColor=white)
- ![macOS](https://img.shields.io/badge/macOS-supported-000000?logo=apple&logoColor=white)
  ![Windows](https://img.shields.io/badge/Windows-supported-0078D4?logo=windows&logoColor=white)
  ![Linux](https://img.shields.io/badge/Linux%20%2F%20WSL-supported-FCC624?logo=linux&logoColor=black)
- ![Berto](https://img.shields.io/badge/Berto-ticket%20management%20on-3833E3) and a role that can view tickets

## Install Node.js

Check what you have:

```bash
node -v      # v22.13.0 or higher is fine
```

If `node` isn't found or the version is older than v22.13.0, install Node.js 22 with
[nvm](https://github.com/nvm-sh/nvm), which installs and switches Node.js versions. Check for nvm first with
`nvm -v`: if it prints a version, skip step 1.

**macOS and Linux**

```bash
# 1. Install nvm
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
# 2. Open a new terminal, then install Node.js 22 and make it the default for new terminals
nvm install 22
nvm alias default 22
```

**Windows** (PowerShell, with [nvm for Windows](https://github.com/coreybutler/nvm-windows))

```powershell
# 1. Install nvm for Windows
winget install CoreyButler.NVMforWindows
# 2. Open a new terminal, then install Node.js 22
nvm install 22
nvm use 22
```

Rather not use nvm? Download the installer from [nodejs.org](https://nodejs.org). Then run `node -v` again.

An install on an older Node.js stops with `Berti needs Node.js 22.13.0 or newer` and the commands to switch;
nothing is installed. (npm on its own only warns, which is how a runner ended up on Node 20 before v0.2.1.)

This repo has an `.nvmrc`, so in a clone `nvm install` and `nvm use` pick the right version on their own
(nvm for Windows doesn't read it; use `nvm install 22.13.0` and `nvm use 22.13.0`).

## Quick start

```bash
npm install -g https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz
berti connect
```

`connect` prints a code like `KQ7M-4XPD-9TRH` and opens Berto's **Approve a machine** page. Type the code there, check the
machine details are yours, and click **Approve**. The terminal then confirms:

```text
✓ Approved by Faisal · Acme workspace
✓ Key saved in macOS Keychain
✓ Starts at login (a LaunchAgent)
● Running in the background. Check it with `berti status`.
```

That's it. The runner now starts on its own every time you log in, and your machine shows as **Online** under
**My machines** in the ticket workspace.

> Only approve a code you started yourself. A machine acts as you, with your role.

### Connecting to a different Berto

`connect` pairs with Berto's production server unless you name another one. To connect to a local or staging Berto
(for example while testing Berto itself), pass its API address with `--api`:

```bash
berti connect --api http://localhost:3000
```

Or set it once in your shell with `export BERTO_API=http://localhost:3000` (PowerShell:
`$env:BERTO_API = "http://localhost:3000"`) and run `berti connect`. The address is saved with the machine,
so `run`, `status` and the start-at-login item keep using it. To move a machine to another Berto, run
`berti disconnect`, then `connect` again with the new address. Berto's **Connect a machine** dialog already
shows the right command for the Berto you're on.

## How it works

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/how-it-works-dark.svg">
  <img alt="Berti starts pairing, Berto returns a code, you approve it in the browser, the runner collects its key once, then stays connected and receives work" src="docs/how-it-works-light.svg">
</picture>

- **One key per machine.** It's saved in your system's credential store, never in a plain settings file.
- **It reconnects on its own** after sleep, Wi-Fi changes or a Berto restart, waiting a little longer each time
  (up to a minute).
- **Paused** means Berto has stopped the machine for now: you were blocked in the workspace, or your role can no
  longer use tickets. The runner checks again every 5 minutes and carries on once that changes.
- **Removed** (from My machines, or because you left the organization) makes the runner delete its key, settings and
  autostart, then stop.

More detail: [Design and roadmap](docs/DESIGN.md) (why it works this way, the whole flow in Berto, what's next) and
[Architecture](docs/ARCHITECTURE.md) (how the code is put together).

## Commands

| Command | What it does |
| --- | --- |
| `berti connect` | Connects this machine to Berto (shows a code to approve) |
| `berti status` | Shows the workspace, where the key is kept and whether Berto still accepts it |
| `berti open` | Opens this machine's page in your browser: its status and log, Ping Berto, Connect and Disconnect |
| `berti logs` | Shows the latest log lines in the terminal |
| `berti autostart off` | Stops starting at login (`on` turns it back on) |
| `berti run` | Stays connected in this terminal (autostart runs this for you) |
| `berti disconnect` | Removes this machine from Berto and forgets its key |
| `berti update` | Installs the newest release and restarts the background runner on it |
| `berti version` | Shows the version |

### Options for `connect`

| Option | Default | Use it to |
| --- | --- | --- |
| `--api <url>` | Berto's production server | Connect to another Berto, e.g. `http://localhost:3000` for local development |
| `--no-browser` | off | Print the link instead of opening the browser (SSH sessions, servers) |
| `BERTO_API` env var | | Same as `--api` |

## Where things live

| | macOS | Windows | Linux |
| --- | --- | --- | --- |
| Settings and log (`runner.db`) | `~/Library/Application Support/Berti` | `%APPDATA%\Berti` | `~/.config/Berti` |
| Machine key | Keychain | Credential Manager | Secret Service (GNOME Keyring, KWallet) |
| Starts at login with | LaunchAgent `ai.berti` | Task Scheduler task "Berti" | systemd user service `berti` |

### This machine's page

`berti open` starts a page for this machine and opens it in your browser. Press Ctrl+C in that terminal to
stop it. On the page:

- **Status**: whether the runner is connected, reconnecting, paused or removed, with the workspace, who it acts as,
  the Berto it talks to (a link), whether it starts at login, and its version.
- **Ping Berto** asks Berto right then whether this machine is accepted (or paused, or removed) and how long the
  answer took. Each ping is written to the log.
- **Disconnect** opens a confirmation first (Cancel, the ✕ or Esc keep it connected). Confirming does what
  `berti disconnect` does: Berto removes the machine, and its key and start-at-login are removed here.
- **Connect** replaces the status while the machine isn't connected. Type Berto's address (it remembers the last
  one), then approve the code it shows in Berto: **Copy code**, **Open Berto to approve**, a countdown, and
  **Cancel**. The page switches back to the status by itself once you approve.
- **The log**, newest first and grouped by day, updating live (**Live** pauses it). Show All, Warnings or Errors,
  search the words, pick one day from the calendar, and choose **Show 10, 25, 50 or 100** lines a page; the page
  numbers sit under the log. On a later page, new lines wait behind a "Show newest" button so your place doesn't move.
- It follows your system's light or dark mode, or the one you pick, and remembers that and your page size.

Only you, on this computer, can open it. It answers on `127.0.0.1` only, on a new random port each time, and the
link carries a one-time key, which the page swaps for a cookie and removes from the address bar. It refuses requests
from other websites and other host names, the usual tricks against local pages, and it runs only while `open` runs.
The log itself lives in `runner.db` (SQLite, built into Node.js) in the settings folder, readable only by you, and
keeps the last 30 days (at most 100,000 lines).

With no credential store available (a headless Linux box, say), the key goes in a `credentials` file beside the
settings that only you can read. `berti status` tells you which one it used.

## Update

```bash
berti update
```

It checks GitHub for a newer release, installs it with the npm of the Node.js you run it from, and restarts the
background runner on the new version. Your key and settings stay. When there's nothing newer it says
`Berti 0.2.1 is the latest version.` and changes nothing.

Autostart remembers the exact Node.js that set it up, so `update` also points it at the Node.js you ran `update`
with. If you switch Node.js versions (nvm, fnm, Volta) without updating, run `berti autostart on`.

Installing by hand works too, from Node.js 22.13 or newer:

```bash
npm install -g https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz
```

The install restarts a connected machine's background runner on the new version by itself, as `update` does. If you
had switched autostart off, it stays off.

### Coming from Berto Runner

Berti is Berto Runner's new name, with its own settings folder, Keychain entry and login item, so connect it once:

```bash
berto-runner disconnect
npm uninstall -g berto-runner
npm install -g https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz
berti connect
```

## Uninstall

```bash
berti disconnect
npm uninstall -g berti
```

## Troubleshooting

| What you see | What to do |
| --- | --- |
| `node: command not found`, or `node -v` older than v22.13.0 | See [Install Node.js](#install-nodejs). |
| `Berti needs Node.js 22.13.0 or newer` | Run the commands it prints (`nvm install 22`, `nvm alias default 22`), then install again. |
| `berti: command not found` | Open a new terminal. Still missing? Check `npm prefix -g`'s `bin` folder is on your `PATH`. |
| `The code expired` | Codes last 10 minutes. Run `berti connect` again. |
| `This machine is connected to … Run berti disconnect first` | It's already connected. Use `status`, or `disconnect` to connect it to another workspace. |
| Offline in Berto although the laptop is on | Run `berti status`, then `berti logs`. If autostart is off, `berti autostart on`. |
| Paused in Berto | Ask a workspace owner to unblock you, or to give your role access to tickets. It resumes on its own. |
| Stopped working after switching Node.js versions | `berti autostart on` |

## Development

```bash
git clone git@github.com:dev-faisal-shehzad/berti.git
cd berti
nvm use             # reads .nvmrc
npm ci
npm test            # builds with tsc, then runs node:test on dist/
npm run check       # type check (src and scripts) + Biome lint and format check, as CI runs it
npm run lint        # Biome lint only
npm run format      # Biome format, writes the fixes
npm run setup       # installs your working copy globally, as `berti`
cp .env.example .env && npm start -- connect   # run your working copy against the Berto in .env (BERTO_API)
```

**VS Code:** install the [Biome extension](https://marketplace.visualstudio.com/items?itemName=biomejs.biome)
(VS Code suggests it when you open the repo, or run `code --install-extension biomejs.biome`). The repo's settings
make it the formatter, so saving a file formats it the way the checks expect. Without it, VS Code marks
`editor.defaultFormatter` in `.vscode/settings.json` as "Value is not accepted". The
[EditorConfig extension](https://marketplace.visualstudio.com/items?itemName=EditorConfig.EditorConfig) is
recommended too. Prettier and ESLint aren't used here; turn them off for this workspace if you have them.

`npm ci` also installs a [Husky](https://typicode.github.io/husky/) pre-push hook that runs the same gate as CI
before anything is pushed: the type check, Biome lint and format check, and the tests. If it stops a push, fix what it
names (`npm run format` fixes formatting), commit, and push again. Skip it once with `git push --no-verify`.

| File | What it does |
| --- | --- |
| `src/cli.ts` | Command-line entry point |
| `src/app.ts` | `connect`, `run`, `status`, `disconnect`, `autostart`, `logs` |
| `src/api.ts` | Pairing and machine REST calls |
| `src/cable.ts` | The live Action Cable connection |
| `src/secret.ts` | Keychain / Credential Manager / Secret Service, with the file fallback |
| `src/autostart.ts` | LaunchAgent, Task Scheduler and systemd |
| `src/machine.ts` | Machine id (a hash of the platform id and your username), OS and hostname |
| `src/config.ts` | Settings file and folders |
| `scripts/build-diagram.mjs` | Rebuilds the animated diagram above (`npm run diagram`); the generated SVGs are committed in `docs/` |

On every push and pull request, CI shows two kinds of checks: **Type check and lint** (once, on Linux) and **Tests**
on macOS, Windows and Linux with the Node.js version in `.nvmrc` (what `nvm use` picks) and the latest LTS. TypeScript is strict, with `noUncheckedIndexedAccess` and unused-code checks on, and the `.mjs` scripts are
type checked through JSDoc (`tsconfig.scripts.json`). [Biome](https://biomejs.dev) lints and formats everything
(`biome.json`).

### Docs and AI agents

| File | For |
| --- | --- |
| [`docs/DESIGN.md`](docs/DESIGN.md) | Why it exists, the pairing and connection flow on both sides, security, roadmap |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | Modules, what runs when, the session state machine, where to make a change |
| [`AGENTS.md`](AGENTS.md) / [`CLAUDE.md`](CLAUDE.md) | Rules for AI coding agents (Codex, Cursor, Claude Code) |
| `.claude/skills/` (linked in `.agents/skills/`) | `/release` and `/try-against-berto` |
| `.serena/project.yml` | [Serena](https://github.com/oraios/serena) code navigation (TypeScript) |
| `.vscode/` | Biome as the formatter, format on save; recommends the Biome and EditorConfig extensions |
| `.editorconfig` | Indent, line length (120, as Biome), LF and UTF-8 for every editor |
| `.husky/pre-push` | Type check, Biome lint + format check and tests before every push |

<details>
<summary>The Berto API it talks to</summary>

- `POST /api/v1/runner/pairings` → `device_code`, `user_code`, `verification_url`, `expires_in`, `interval`.
- `POST /api/v1/runner/pairings/token` with `device_code`: 428 waiting, 429 slow down (+5 s), 403 denied, 410 expired,
  200 with the key (handed over once).
- `GET` and `DELETE /api/v1/runner/machine` with the key in `X-API-Key`.
- Action Cable at `/cable` with `Authorization: Bearer <key>`, channel `RunnerChannel`, action `heartbeat` every 30 s
  with `runner_version`. Messages: `paused` (with a `reason`) and `removed`. 10 s without a ping counts as a lost
  connection.

</details>

## Releasing

Berti is installed from GitHub releases, not npm (`"private": true` in `package.json` stops an accidental
`npm publish`). Each release carries a ready-built package, so installing needs no build tools. To release:

1. Bump `version` in `package.json` (`npm version minor --no-git-tag-version`). Berto's My Machines list shows each
   machine's version.
2. Commit, then tag it with the same version: `git tag v0.2.0 && git push origin main --tags`.
3. The Release workflow runs the tests, builds the package and publishes the release with `berti.tgz` (what
   the install command above downloads) and `berti-0.2.0.tgz` (to pin that version).

## License

[MIT](LICENSE) © 2026 Faisal Shehzad
