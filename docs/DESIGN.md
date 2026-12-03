# Berti: design and roadmap

What Berti is, why it exists, how it works end to end (on the laptop and in Berto), and what comes next.
The README covers installing and using it; this document covers the thinking behind it.

**Status (December 2026):** v0.1.0, renamed from Berto Runner. Pairing, staying connected, pausing and removing all work on macOS, Windows and
Linux. The runner does not run any work yet; that is the next piece.

## Contents

1. [Why it exists](#1-why-it-exists)
2. [Goals, non-goals and anti-goals](#2-goals-non-goals-and-anti-goals)
3. [Approaches considered](#3-approaches-considered)
4. [The pieces](#4-the-pieces)
5. [Connecting a machine (pairing)](#5-connecting-a-machine-pairing)
6. [Staying connected](#6-staying-connected)
7. [Paused and removed](#7-paused-and-removed)
8. [The key](#8-the-key)
9. [On the computer: files, keyring and autostart](#9-on-the-computer-files-keyring-and-autostart)
10. [In Berto: data, endpoints and the live channel](#10-in-berto-data-endpoints-and-the-live-channel)
11. [Security](#11-security)
12. [Distribution and releases](#12-distribution-and-releases)
13. [Testing](#13-testing)
14. [What's next](#14-whats-next)
15. [Open decisions](#15-open-decisions)
16. [Decision log](#16-decision-log)

## 1. Why it exists

Berto is a CRM with a ticket workspace: client requests become tickets on boards, and developers work them. The
longer goal is to let a person send a ticket from Berto **to a developer's computer**, where Claude Code builds it
(the `/work-ticket` skill: branch, code, checks, pull request, ticket updated), then tests it in a real browser and
records proof (`/record-proof`). Those skills already exist and already run on developers' laptops; today a person
starts them by hand.

What was missing is the first link: **Berto knowing about a developer's computer**: that it exists, whose it is,
whether it is online, and a safe way to hand it work later. Berti is that link.

The first idea was an ngrok URL on each laptop that Berto would call. It was rejected: it exposes a machine holding
source code and secrets to the internet, the URL changes, and a sleeping laptop breaks it. The runner turns the
direction around: **the laptop calls out to Berto**, like a GitHub Actions self-hosted runner.

## 2. Goals, non-goals and anti-goals

**Goals**

- A developer connects a computer (macOS, Windows or Linux) in under two minutes: one copied command, one approval.
- The computer connects **out** to Berto over port 443. Nothing listens on the laptop; no ngrok, no router changes.
- The developer sees their computers in **My Machines** in Berto, online or offline live, and can rename or remove
  one.
- It survives sleep, Wi-Fi changes and reboots without the developer doing anything.
- Everything the computer later does is credited to the developer who approved it.

**Non-goals (for now)**

- Sending tickets to a computer and running Claude there (next piece, see [What's next](#14-whats-next)).
- Owners managing other members' computers. Blocking a member already pauses their computers.
- A desktop or menu-bar app, auto-update, Homebrew/winget/.deb packages, signed binaries.
- One computer connected to several workspaces at once.

**Anti-goals (a failure even if it works)**

- Anything that opens an inbound port on the developer's machine.
- A computer acting with more rights than the developer who approved it, or after the developer is blocked.
- Someone getting their computer approved under another person's name (phishing the approval).
- The key shown in the UI, a URL, a log or a database history row.

## 3. Approaches considered

1. **A small CLI that connects out; every screen lives in Berto (chosen).** Pull-based, one program for all three
   systems, approval by code, live status over Action Cable.
2. **A menu-bar app.** Friendlier, but a signed app to build and update on three systems. It can wrap the CLI later.
3. **No laptops: run Claude in GitHub Actions.** Nothing to install, but recording proof needs Postgres, Rails and
   Next.js in CI, and the developer's own setup (branches, logins, tools) would be lost.
4. ~~ngrok on each laptop.~~ Rejected, see above.

The runner was first designed in Go (one static binary per system). It was rewritten in **Node.js/TypeScript**
before release: every Berto developer already has Node, the keyring and WebSocket libraries are mature, and the
code is shorter. It lives in its own public repo so it can be installed without access to Berto's private repo.

## 4. The pieces

```
Developer's computer                                   Berto
┌──────────────────────────┐   HTTPS / WSS, port 443   ┌───────────────────────────────┐
│ berti             │ ─────── outbound ───────▶ │ Rails API   /api/v1/runner/*  │
│  · key in the keyring    │                           │ Action Cable /cable           │
│  · starts at login       │ ◀── paused / removed ──── │   RunnerChannel               │
└──────────────────────────┘                           │ Web app     /workspace/...    │
                                                       └───────────────────────────────┘
```

| Piece | Where | What it does |
|---|---|---|
| `berti` | this repo | Pairs, stores the key, starts at login, holds the live connection |
| Pairing and machine endpoints | Berto API | Start a pairing, hand over the key once, check or remove a machine |
| `RunnerChannel` | Berto Action Cable | The live line: heartbeats in, `paused` / `removed` out |
| **My Machines** | Berto web, `/workspace/machines` | The developer's computers, live status, rename, remove |
| **Connect a Machine** dialog | Berto web | Per-system steps: check Node.js, install, `berti connect` |
| **Machine flow** | Berto web | An animated walkthrough of the whole flow, beside Connect a Machine |
| Approve page | Berto web, `/workspace/machines/approve` | Type the code, see the machine, Approve or Deny |

## 5. Connecting a machine (pairing)

Pairing follows the shape of OAuth's device authorization grant (RFC 8628), the same flow a TV uses to sign in.

1. The developer opens **Workspace → My Machines → Connect a Machine** in Berto and copies the install command.
2. `berti connect` sends the machine's details to `POST /api/v1/runner/pairings` (no login needed):
   hashed hardware id, computer name, OS, OS version, CPU architecture, runner version.
3. Berto answers with a secret `device_code`, a short `user_code` (12 characters from an alphabet without look-alike
   letters, shown as `KQ7M-4XPD-9TRH`), the approval page URL, `expires_in` (600 s) and `interval` (5 s).
4. The runner prints the code and opens the approval page in the browser. **The URL never carries the code.** The
   developer types it from the terminal. That is what stops a "click here to approve" link from getting someone
   else's computer approved.
5. The approval page shows the machine's name, system, runner version and "Will act as <name>", the workspace it
   joins, and the warning "Only approve a code you started yourself", with **Approve** and **Deny**.
6. Meanwhile the runner polls `POST /api/v1/runner/pairings/token` every `interval` seconds:

   | Answer | Meaning | The runner |
   |---|---|---|
   | 428 `authorization_pending` | Not approved yet | keeps polling |
   | 429 `slow_down` | Polling too fast | adds 5 s to its interval |
   | 403 `access_denied` | Denied | stops: "The connection was denied in Berto" |
   | 410 `expired_token` | 10 minutes passed | stops: run `connect` again |
   | 200 | Approved | gets the key **once**, plus machine, workspace and person names |

7. The runner saves the key in the keyring, writes `config.json` (never the key), turns on autostart and starts
   running in the background.

A machine joins the workspace the approver has open. If the runner is already connected, `connect` refuses and
says to `disconnect` first, so no workspace is left with an orphaned machine. Approving the same computer again
(same workspace, same person, same hardware id) updates the existing row and revokes its old key, so My Machines
never lists a computer twice. A different person on the same computer gets their own row: the hardware id is a
hash of the OS machine id **and** the OS user name.

## 6. Staying connected

- `berti run` (what autostart starts) opens `wss://<api>/cable` with `Authorization: Bearer <key>` and
  subscribes to `RunnerChannel`.
- Once the subscription is confirmed it sends a `heartbeat` (with its version) every **30 s**; Berto records
  `last_seen_at`. A machine is **online** while it was seen in the last **90 s**, and shows offline at once when the
  socket closes.
- If nothing arrives from Berto for **10 s** (Action Cable pings every 3 s), the runner treats the connection as
  lost.
- After a lost connection it reconnects with back-off: **1 s, doubling to 60 s, each wait ±20 %**, reset once
  connected. Sleep, Wi-Fi changes and Berto restarts are all just a lost connection.
- Every state change sends `machines_changed` (ids only) to the developer's Berto tabs, so My Machines updates
  without a reload. It also refetches every 30 s, so a stale online dot clears.

## 7. Paused and removed

A machine may act only while its developer could. In Berto, `Machine#usable?` means: key valid, the developer still
a member of the workspace and not blocked, the developer is an owner or has `tickets.view`, and ticket management is
on for the workspace.

| Cause | Live connection | In My Machines | Comes back |
|---|---|---|---|
| Removed in Berto, or `berti disconnect` | closed, runner told `removed` | gone, key revoked | no, connect again |
| Developer removed from the workspace | closed, runner told `removed` | gone, key revoked | no |
| Developer blocked | closed, runner told `paused` (`member_blocked`) | "Paused", with the reason | yes, on unblock |
| Lost ticket access, or ticket management off | closed within one heartbeat, `paused` (`no_ticket_access`) | "Paused" | yes, when access returns |

What the runner does with each ending of a session (`src/cable.ts` → `src/app.ts`):

| Ending | Runner |
|---|---|
| `lost` | reconnect with back-off |
| `paused` | keep the key, log the reason, try again in **5 minutes** |
| `removed` | delete the key, `config.json` and autostart, then exit 0 |
| `rejected` (cable refused: 401/403/404, or the subscription rejected) | ask `GET /api/v1/runner/machine`: paused → wait 5 minutes; 401/403 → removed, forget everything; anything else → back-off |

The `rejected` check matters: a laptop that was offline when someone removed it never hears `removed`, so the
refused reconnect plus the 401 from the check is how it finds out. A blocked developer's machine can still connect
long enough to be told it is paused (`Machine.for_key` finds it even though the key's creator is blocked), so the
runner waits instead of deleting its key.

## 8. The key

- Each machine gets **its own Berto API key**, created by the developer, holding the developer's role at approval.
  So every existing rule applies: blocking the member stops it, revoking it stops it, and what it does is credited
  to the developer.
- **The key's role follows the developer's role**: when their role changes, their machines' keys move with it.
- The key is shown once, to the runner, at the end of pairing. It is never shown in the web app, never put in a
  URL, never logged, and kept out of Berto's history tables.
- Machine keys are hidden from the workspace's own API keys page, so nobody can revoke one there and leave a ghost
  machine.
- On the computer it lives in the system keyring (see below). REST calls send it as `X-API-Key`; the live
  connection sends it as an `Authorization: Bearer` header.

## 9. On the computer: files, keyring and autostart

| | macOS | Windows | Linux |
|---|---|---|---|
| Config folder | `~/Library/Application Support/Berti` | `%APPDATA%\Berti` | `~/.config/Berti` |
| Key | Keychain | Credential Manager | Secret Service, else a 0600 `credentials` file |
| Autostart | LaunchAgent `ai.berti` | Task Scheduler task "Berti", at logon | systemd user unit `berti.service` |

- The folder holds `config.json` (Berto address, machine id and name, workspace, person) and `runner.db`, a SQLite
  file with the runner's log (30 days, at most 100,000 lines). `berti logs` prints the last 100 lines and
  `berti open` shows them on the machine's own page (below). Both are created so only you can read them.
  The machine's settings will go in `runner.db` too, edited on the same page.
- **The machine's page** (`berti open`) is for its developer only, so it lives on the machine, not in Berto:
  127.0.0.1 only, a random port, a one-time key in the link swapped for a cookie, `Host` and `Origin` checks against
  DNS rebinding and other sites, and it runs only while the command runs. Jupyter and Syncthing work the same way.
  Besides the log it can **Ping Berto**, **Connect** (the same pairing as `connect`, with the code on the page) and
  **Disconnect** (the same as `disconnect`, after a confirmation). Those actions are POSTs that also need the page's
  `Origin` and a JSON body, which a plain form on another site can't send, and Disconnect needs
  `{"confirm":"disconnect"}`, which only the confirmation sends.
- The keyring entry is service `ai.berti`, account = the Berto API host, so a local Berto and production
  don't overwrite each other. If the keyring can't store and read back the key (a headless Linux server), it falls
  back to the `credentials` file and `status` says so.
- Autostart runs **as the developer, never as a system service**, so later work runs with their repo access. It
  stores the absolute path of the Node binary and the script, because login items don't load nvm.
- It restarts only after a crash: macOS `KeepAlive` with `SuccessfulExit` false, systemd `Restart=on-failure`. A
  removed machine exits 0 and stays stopped. On a Linux server, `loginctl enable-linger` keeps it running without a
  login session.

## 10. In Berto: data, endpoints and the live channel

This part lives in Berto's own (private) repo. It is described here so the runner's side makes sense.

**Tables**

- `machines`: workspace, developer, its API key (unique), name (from the computer name, editable, up to 60
  characters), hashed hardware id, OS, OS version, architecture, runner version, `connected_at`, `last_seen_at`. One
  kept row per workspace + developer + hardware id. Soft-deleted when removed.
- `machine_pairings`: SHA-256 of the device code, the user code, status (`pending`, `approved`, `denied`,
  `expired`, `claimed`), expiry, the machine details, the request IP, and once approved who approved it and the
  key (encrypted until claimed). A daily job deletes old rows.

**Endpoints**

| Who | Endpoint | What |
|---|---|---|
| Anyone (throttled per IP: 10 an hour) | `POST /api/v1/runner/pairings` | start a pairing |
| Anyone (throttled: 60 a minute) | `POST /api/v1/runner/pairings/token` | poll for the key |
| The machine (its key, `X-API-Key`) | `GET /api/v1/runner/machine` | is it still accepted, and if paused why |
| The machine | `DELETE /api/v1/runner/machine` | remove itself (`disconnect`) |
| Signed-in person | `GET machine_pairings/:code`, `POST …/approve`, `POST …/deny` | the approve page (wrong codes throttled: 10 per 10 minutes) |
| Signed-in person | `GET machines`, `PATCH machines/:id` (name), `DELETE machines/:id` | My Machines |

All answers use Berto's usual envelope: `{ "success": true, "data": … }` or
`{ "success": false, "code": "…", "message": "…" }`.

**The live channel**

- The cable connection accepts an `Authorization: Bearer` header holding a kept machine's key, and identifies the
  connection by that machine and its developer. The runner sends no browser `Origin`, so a valid machine key is
  what lets it past the origin check.
- `RunnerChannel` checks the machine on subscribe and on every heartbeat. If it may not act it sends
  `{ "type": "removed" }` or `{ "type": "paused", "reason": "…" }` and stops.
- Heartbeats update `last_seen_at` and the runner version without writing history or firing webhooks.
- Blocking, removing or changing a member's role updates their machines at once (`Machines::MembershipSync`).

## 11. Security

- **No inbound connection to the laptop, ever.** Everything is outbound HTTPS/WSS.
- **Approval needs a signed-in person typing a 10-minute, single-use code**, which the URL never carries. Wrong
  codes are throttled, and the page names the machine and who it will act as.
- **The key is handed over once**, stored in the keyring, and never appears in the UI, URLs, logs or history.
- **A machine has exactly its developer's rights**, pauses with their access and is gone with their membership. It
  can be removed from Berto or from the laptop.
- The hardware id is a hash; the raw OS machine id never leaves the computer.
- The runner has two runtime dependencies (`ws`, `@napi-rs/keyring`), both pinned in `package-lock.json`.

## 12. Distribution and releases

- **Not on npm, by choice.** The package is `"private": true`. Each release attaches a tarball to its GitHub
  release, and the install command always points at the latest:

  ```bash
  npm install -g https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz
  ```

- Needs Node.js 22.13.0 or newer (the version in `.nvmrc`, which CI also uses). The README and Berto's Connect dialog explain checking `node -v` and installing nvm
  first when it's missing.
- Releasing: bump `version`, commit, tag `vX.Y.Z`, push the tag. The release workflow checks the tag matches the
  version, runs the type check, Biome and tests, packs, and publishes `berti.tgz` and
  `berti-X.Y.Z.tgz` with generated notes.
- No code signing is needed: npm installs don't carry quarantine or Mark-of-the-Web flags.

## 13. Testing

- **Unit tests** (`npm test`, `node:test`): the API client's polling answers (pending, slow down, denied, expired,
  approved), the cable session's endings against a fake Action Cable server, keyring fallback to the file,
  back-off bounds, the hardware id, and `App` refusing a second connect.
- **CI** runs the type check and Biome once as **Type check and lint**, and `npm test` on macOS, Windows and Ubuntu
  with the Node version in `.nvmrc` and the latest LTS, each then packing the tarball, installing it globally and running `berti version`.
- **By hand** against a local Berto (see `AGENTS.md`): connect, approve, status, block and unblock the member
  (paused, then back), remove from My Machines (the runner forgets its key), and `disconnect`.
- Berto's side has its own request, model, job and channel specs in its repo.

## 14. What's next

1. **Send a ticket to a machine.** A "Build with Claude" action on a ticket picks one of the developer's online
   machines and sends the job over `RunnerChannel`. The runner acknowledges, reports progress and the result.
2. **Run Claude Code on it.** The runner finds the repo for the ticket's board, starts Claude Code there with
   `/work-ticket` (branch, build, checks, pull request, ticket moved to Code review) and streams its status back.
3. **Test and record.** A "Test & record" action runs `/record-proof` on the same machine and attaches the video to
   the ticket.
4. **Repo → folder mapping.** Each machine says where each repo lives (`~/Projects/berto`,
   `~/Projects/other-repo`, …), so a ticket from any board lands in the right checkout.
5. **One job at a time, with limits.** A busy machine is skipped or queues, a job can be cancelled from Berto, and
   the runner never runs anything Berto didn't send for this developer.
6. Later: owners seeing their team's machines, auto-update, a menu-bar app wrapping the CLI.

## 15. Open decisions

1. **How jobs are described and trusted** once they run code: which commands the runner may start, and whether the
   developer confirms each job on the machine at first.
2. **A public download for people without Node.js** (a standalone binary), and with it Apple notarisation and
   Windows code signing: who owns the certificates, and when.

## 16. Decision log

| Date | Decision | Why |
|---|---|---|
| 2026-12-03 | Outbound runner, not ngrok | No inbound port, survives sleep and network changes |
| 2026-12-03 | Device-code pairing, code typed by the person | Stops approval phishing |
| 2026-12-03 | One API key per machine, role follows the developer | Existing rules (block, revoke, credit) apply unchanged |
| 2026-12-03 | Paused keeps the key, removed forgets it | A block is temporary; a removal is not |
| 2026-12-03 | Node.js/TypeScript instead of Go | Every developer has Node; less code; mature keyring and WebSocket libraries |
| 2026-12-03 | Own public repo, MIT | Installable without access to Berto's private repo |
| 2026-12-03 | GitHub release tarballs, never npm | Stays under the author's control; `github:` installs can't build |
