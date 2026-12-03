---
name: try-against-berto
description: Use when asked to try, check or test Berti against a real Berto — "/try-against-berto", "test the runner end to end", "check pairing works", "does pause/remove still work", "try this branch against local Berto". Builds this checkout, connects it to a local (or named) Berto, walks pairing, status, pause, resume, remove and disconnect, and reports each step as pass or fail.
argument-hint: "[Berto API address, default http://localhost:3000]"
---

# Try Berti against a real Berto

Unit tests fake Berto; this checks the real thing. Use it after any change to `api.ts`, `cable.ts`, `app.ts`,
`secret.ts` or `autostart.ts`, and before a release.

**Never connect a test build to Berto's production server** (the default when no address is given) unless the person asks for exactly
that. Never read, print or paste the machine key or anyone's password. Approve codes in the browser as the signed-in
person, or ask them to.

## 1. Berto must be running

Default: the Berto backend on `http://localhost:3000` and the web app on `http://localhost:3001` (started from
Berto's own repo). Check:

```bash
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/up
```

Not 200 → ask the person to start Berto (or for the address to use) and stop. Ticket management must be on for the
workspace they sign in to, and they need `tickets.view` (owners have it).

## 2. Install this checkout

```bash
berti status 2>/dev/null   # already connected? note where; disconnect only with the person's OK
npm ci && npm run setup           # build, pack, install globally as berti
berti version              # must show this checkout's version
```

Or run the checkout without installing it: `cp .env.example .env` (set `BERTO_API` to the Berto you're testing),
then use `npm start -- <command>` wherever these steps say `berti <command>`.

## 3. Walk the paths

Record pass or fail for each, with the output line that proves it.

1. **Pair.** `berti connect --api <address> --no-browser`, run in the background so its output can be read.
   It prints a code. Approve it at `<web address>/workspace/machines/approve` (type the code; the URL never carries
   it). Expect: "✓ Approved by …", "✓ Key saved in …", "✓ Starts at login …".
2. **Refuse a second connect.** `berti connect --api <address>` again → "This machine is connected to …".
3. **Status.** `berti status` → "In Berto: accepted", autostart on.
4. **Online.** My Machines in Berto shows the machine online within a few seconds; `berti logs` shows
   "● Connected. Waiting for work."
5. **Pause.** Block the member in Berto (or switch ticket management off) → the log shows "Paused by Berto (…).
   Trying again in 5 minutes." and My Machines shows Paused. Unblock → it reconnects at the next 5-minute retry.
6. **Remove from Berto.** Remove the machine in My Machines → the log shows "This machine was removed from Berto.
   Forgetting its key."; `berti status` says it isn't connected; autostart is gone.
7. **Disconnect from the laptop.** Connect again (step 1), then `berti disconnect` → "Disconnected …", and
   the machine disappears from My Machines.
8. **Denied and expired** (optional). Connect and press Deny → "The connection was denied in Berto". Connect and
   wait 10 minutes → "The code expired".

## 4. Clean up

Leave the computer as it started: `berti disconnect` if this run connected it, and re-install the released
version if the person uses the runner day to day:

```bash
npm install -g https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz
```

## 5. Report

A table of the steps with pass / fail and the proving line, the system and Node version (`berti version`),
and anything that looked wrong even if it passed.
