---
name: release
description: Use when asked to release Berti — "/release", "cut a release", "release 0.2.0", "publish a new version", "tag a release". Bumps the version, checks everything, tags it, lets the release workflow publish the GitHub release, then installs the published tarball to prove it works. Never publishes to npm.
argument-hint: "[patch | minor | major | X.Y.Z, default patch]"
---

# Release Berti

Berti ships as a tarball on a GitHub release, **never on npm** (`"private": true` blocks `npm publish`; don't
work around it). The release workflow (`.github/workflows/release.yml`) does the publishing when a `v*` tag is
pushed. Works the same in Claude Code, Codex and Cursor; needs `git`, `npm` and the GitHub CLI (`gh`).

Pushing a commit and a tag is outward-facing: **ask once before pushing**, showing the version and what changed.

## 1. Check the starting point

```bash
git switch main && git pull --ff-only
git status --short          # must be empty; stop and ask if not
gh release list -L 3        # the last released version
git log --oneline "$(git describe --tags --abbrev=0)"..HEAD   # what this release carries
```

Nothing since the last tag → say so and stop.

## 2. Pick the version

- Argument `patch` (default), `minor` or `major`, or an exact `X.Y.Z`.
- Suggest `minor` if a commit adds a command, an option or a new message from Berto; `major` if an existing command
  changes behaviour people rely on. Say which and why; the person decides.

```bash
npm version <patch|minor|major|X.Y.Z> --no-git-tag-version
```

That updates `package.json` and `package-lock.json` only.

## 3. Prove it before tagging

```bash
npm ci
npm run check      # strict types + Biome
npm test
npm pack           # look at the file list: dist/*.js (no *.test.js), README.md, LICENSE, package.json
```

Any failure → fix it first (or stop and report). Delete the local `.tgz` afterwards.

## 4. Commit, tag, push (after the person's OK)

```bash
git add package.json package-lock.json
git commit -m "Release vX.Y.Z"
git tag vX.Y.Z
git push origin main
git push origin vX.Y.Z
```

## 5. Watch the release workflow

```bash
gh run list --workflow release.yml -L 1
gh run watch <run id> --exit-status
```

It refuses a tag that doesn't match `package.json`, runs the checks and tests again, then creates the release with
generated notes and two assets: `berti-X.Y.Z.tgz` and `berti.tgz` (the name the install command's
`releases/latest/download/` URL needs). If it fails, read the log (`gh run view <id> --log-failed`), fix, and
re-tag only after deleting the bad tag **with the person's OK** (`git push --delete origin vX.Y.Z`).

## 6. Prove the published tarball installs

```bash
gh release view vX.Y.Z --json assets --jq '.assets[].name'
npm install -g https://github.com/dev-faisal-shehzad/berti/releases/latest/download/berti.tgz
berti version       # must print X.Y.Z
```

## 7. Report

The version, the release URL, the commits it carries (one line each, in plain words), and the `berti version`
output. If Berto's Connect a Machine dialog or Help Center article should mention something new, say so.
