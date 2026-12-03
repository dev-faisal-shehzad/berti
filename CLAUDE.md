# CLAUDE.md

This file guides Claude Code in this repo. The rules are shared with other agents and live in `AGENTS.md`:

@AGENTS.md

## Claude Code specifics

- **Skills in this repo** (`.claude/skills/`, linked into `.agents/skills/` for Codex and Cursor):
  - `/release`: bump the version, tag and publish a GitHub release, then check the tarball installs.
  - `/try-against-berto`: build this checkout, connect it to a local Berto and walk the pairing, status, pause and
    remove paths by hand.
- **Serena** is set up for this repo (`.serena/project.yml`, TypeScript). Prefer `find_symbol` /
  `find_referencing_symbols` over grep for code structure, and `rename_symbol` over find-and-replace.
- The design and roadmap live in `docs/DESIGN.md`. Update it when behaviour or the protocol changes, in the same
  change.
