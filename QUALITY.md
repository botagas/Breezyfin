# Breezyfin quality and audits

Use [CHECKS.md](./CHECKS.md) for the merge and release runbooks. See
[DEVELOPING.md](./DEVELOPING.md) for individual audit commands and
[WORKAROUNDS.md](./WORKAROUNDS.md) for upstream constraints.

## What each gate checks

| Gate | Scope |
| --- | --- |
| `npm run lint` | Standalone ESLint with the repository's React 18 configuration. Enact builds skip embedded lint, so a build cannot replace this gate. |
| Jest | Policy, service and component regressions. Use `src/testUtils/renderWithBreezyfin.js` for Sandstone and Spotlight integration. TV tests remain necessary for decoder, layout and remote behavior. |
| `npm run audit` | Repository rules: documentation and script wiring, metadata, logs, hygiene, runtime compatibility, licenses, boundaries, cycles, hotspots, styles and duplication. No npm advisory lookup. |
| `npm audit --omit=dev --audit-level=high` | Production dependency advisories. High and critical findings fail the release gate. Review lower severities as well. |
| `npm audit` | Includes development dependencies. Assess developer, CI and artifact exposure separately. |

## Dependency triage

1. Compare the candidate lockfile with the affected versions and paths. Use
   `npm explain <package>` to identify owners. A package can have both production
   and development copies. Dependabot reports default-branch alerts; npm also
   reports affected parent packages. Do not compare totals as if they were identical.
2. Check what runs during installation, builds, tests, and local development.
   Inspect generated assets and the IPK for unintended code, inline or external
   source maps, credentials and private paths. A development-only label does not
   rule out a compromised build or unsafe output.
3. Block publication for a failed production gate or a credible unresolved threat
   to the build or artifact. Keep development servers local and process only trusted
   inputs in privileged release jobs. Record outstanding tooling fixes in [TODOS.md](./TODOS.md).
4. Prefer compatible updates. Review lockfile changes and repeat the clean-install
   checks before release. Do not run `npm audit fix --force` or change dependency
   classification to suppress findings. See WA-010 for nested Enact CLI dependencies.

## Interpreting repository audits

- Hotspot growth is advisory. Parsing or baseline validation failures block the
  audit. Review changes before running `npm run audit:hotspots:update`.
- The custom duplicate audit and JSCPD cover different code and normalization.
  Review duplicated logic before extracting shared APIs. Do not distort code to
  satisfy a clone detector or hide a false positive.
- Stylelint checks CSS and LESS correctness, including compatibility files. The
  style audits also check imports, reachability, unused classes and theme tokens.
- Add or replace a tool only after measuring the coverage gap and checking
  compatibility with Enact, Sandstone and webOS packaging.

## Runtime Diagnostics Performance Contract

- `Enable Diagnostics` defaults off and is the runtime authority for optional overlays, console capture, playback request/decision snapshots, source summaries, runtime diagnostic state, performance counters, and full subtitle canvas/layout sampling.
- Build flags only control persistent-logging capability. They must not silently activate diagnostics in stable, develop, CI, or local production bundles.
- Critical AppCrashBoundary render/global/unhandled-rejection records bypass the runtime master but still respect the absolute persistent-logging disable flag.
- Correctness paths remain active with Diagnostics off: recovery, HLS classification, subtitle readiness/fallback policy, and the bounded external-renderer empty-output watchdog.
- Tests that assert optional diagnostic snapshots must pass `enableDiagnostics: true`. Tests for normal production behavior should verify those snapshots remain empty or null by default.
- Performance measurements are valid only after confirming Diagnostics is off, or when intentionally comparing Diagnostics off/on. The Performance Overlay calibrates 30/60 Hz cadence and reports estimated missed refreshes separately from next-frame input delay.

## Release Supply-Chain Checks

- `npm run audit:runtime-deps` verifies that the production closure remains on Enact 4,
  Sandstone 2, and React 18 without mixed runtime generations.
- The same audit verifies that Enact CLI resolves its build-time `react-is` alias to
  Breezyfin's pinned React 18-compatible root package. This prevents the CLI's React 19
  element checks from entering development bundles.
- `npm run audit:licenses` validates the generated `THIRD_PARTY_NOTICES.txt`, including copied subtitle-engine and Museo font licenses.
- `npm run audit:repository-hygiene` rejects backup and temporary artifacts. Contributors may add an ignored
  `.breezyfin-hygiene.local.json` file, or set `BREEZYFIN_HYGIENE_PATTERNS_FILE`, to apply private literal
  checks locally if needed.
- `npm run report:package-size` groups packaged bytes into app bundles, iLib, subtitle engines, fonts, source maps/declarations, and other files.
- Check the actual build mode, not the release channel. Both release workflows
  use `pack-p`. A local development build can retain source maps.
