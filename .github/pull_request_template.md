## Summary

<!-- What changed and why, for the person running berti. Not a list of files. -->

## Type of change

- [ ] Bug fix
- [ ] New feature or command
- [ ] Breaking change (a command, option, file location or message people rely on changes)
- [ ] Change to how the runner talks to Berto (pairing, REST or the live connection)
- [ ] Refactor (no change in behaviour)
- [ ] Docs, CI or tooling only

## Related issues

<!-- e.g. Closes #12 -->

## How it was tested

<!-- Unit tests added or changed, and any check by hand: which system (macOS / Windows / Linux), against which Berto
(local or production), and which commands. See the /try-against-berto skill for the full walk-through. -->

## Checklist

- [ ] `npm run check` and `npm test` pass (the pre-push hook runs both)
- [ ] Messages the CLI prints are plain English and say what to do next
- [ ] No key, token or `.env` value in code, tests, logs or this PR
- [ ] A protocol change has its Berto side ready, and `docs/DESIGN.md` updated
- [ ] README, `AGENTS.md` and `docs/` updated if behaviour or commands changed
