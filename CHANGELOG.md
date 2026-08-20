# interview-guard Changelog

## 1.0.2 (20 Aug 2026)
- Added a test suite (97 tests, `node:test`, no new dependencies) covering repo/dependency
  checks, report formatting, the GitHub/npm/OSV API clients, sandbox generation, and the
  full CLI pipeline end to end
- Exported previously-internal functions (`run`, `runSandbox`, `runRepoChecks`,
  `runDependencyScan` in `bin/cli.js`; the pure helpers in `lib/sandbox.js`) so they're
  directly testable
- Fixed an empty `author` field in `package.json`

## 1.0.1 (28 Jul 2026)
- Fixed: the CLI silently did nothing when installed via npm/npx. Main-module detection
  now resolves symlinks with `realpath` before comparing paths, since npm/npx always
  invoke the bin through a symlink

## 1.0.0 (28 Jul 2026)
- Initial public release: repo legitimacy checks (age, popularity, commit activity, owner
  account age/type) via the GitHub API, an npm dependency safety scan (publish age,
  downloads, install scripts, OSV advisories), isolated Docker sandbox generation, and a
  plain-language GREEN/YELLOW/RED summary report
