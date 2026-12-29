# apm upgrade runbook

What to do when the installed `apm` version is newer than the `ceiling` in
`apm-range.json`. Until this runbook has been completed for the new version,
`docs/apm-behavior.md` and every claim resting on it are stale: treat them as
hypotheses, not facts.

## Who runs it

- **A release the gate passes:** nobody. CI runs steps 1 and 2 and Renovate
  merges the bump.
- **A held release:** the apm agent (`.github/workflows/apm-agent.yml`, its
  brief `.github/apm-agent-prompt.md`). It refreshes the fixtures, diffs the
  apm source from `sourceRead`, does steps 3 to 5 and opens one pull request
  with old against new per changed fixture; CI runs the tests on it. It runs
  no command: the open-bug and `CLAUDE_CONFIG_DIR` measurements of step 5 stay
  with whoever merges, and its summary names the issues.
- **By hand:** only when the agent's run failed, or for a measurement it could
  not make. Then follow every step below.

## Safety first

- Every `-g` command runs against a sandbox `HOME`, never the real home
  (`.claude/rules/apm-driver.md` → Danger). Auth survives the redirect via
  `GITHUB_TOKEN=$(gh auth token)`; set `GITHUB_APM_PAT` too — apm resolves
  it first.
- Never run a bare `apm uninstall -g` (ADR-0013's context records why). The
  one permitted form is a *named* package under a sandbox `HOME`, solely to
  re-capture `apm-uninstall-global-ok.txt` in step 2.

- A default install spends the IP address's anonymous GitHub quota (60 an
  hour), token or not; an auth-first install (`APM_GITHUB_AUTH_FIRST=1`)
  spends none (`docs/apm-behavior.md` § Install signals). Run setup installs
  by hand auth-first; run every command whose output you keep or measure
  default, as the capture script does. The capture script refuses to start on
  a short quota; before any other batch run
  `node scripts/github-quota.mjs <calls>` and wait for the reset it prints.
  Discard any capture that holds a `GitHub API rate limit hit` line. The
  canaries pass on a spent quota; only captures need it.

## When CI records and when it reuses

Each leg of the `apm` job records apm's output once per pull request and keeps
it in the GitHub Actions cache. A later run of that pull request reuses the
recording when apm's version and the recording code (`RECORDING_CODE` in
`scripts/apm-recording.mjs`) are unchanged. It then spends no quota on the
captures. Every run judges the recording against its own fixtures and `main`,
and runs the canaries and tests.

CI records again when the cache holds no valid recording. It never keeps a
recording with a missing or failed case or a `GitHub API rate limit hit` line.
The gate's log says `apm captures: reused …` or
`apm captures: recorded in this run, …`. On a reuse the log still holds one
`anonymous GitHub quota` line: the canary script prints it and never waits.

To force a fresh recording, delete the pull request's entries, then re-run the
`apm` jobs:

```sh
gh cache list --key apm-recording-pr-<number>-
gh cache delete <id>
```

A local `node scripts/capture-apm-fixtures.mjs` always records.

## Steps

1. **Record the new version.** `apm --version`, and note it for step 4.
2. **Re-verify the command-backed claims.** Run
   `node scripts/capture-apm-fixtures.mjs --write`: it re-runs the
   Command-output captures of `tests/fixtures/README.md`, copies each one that
   differs over its fixture and sets every row's mark per that README's
   bookkeeping. Re-run any other README capture by hand from its recorded
   command and conditions, and set its mark.
   Then run the real-apm lanes: the canary tests, via
   `scripts/run-apm-canary.sh`, and the integration suite. Set
   `MAESTRO_FLOOR_APM` to an apm binary of the `floor` version: the upgrade
   canary installs with it, then installs and uninstalls with the new one, and
   is skipped without it. A failing lane is
   the finding, not an obstacle — it marks a behavior change. The canaries are
   a gate: the upgrade is not done until they are green against the new
   version.
3. **Re-verify the source-read claims.** Some claims in
   `docs/apm-behavior.md` are marked "(source)" — no command proves them.
   Diff the named functions between the old and the new apm source (currently:
   `_read_yaml_targets`, `declared_target_profiles`, `_is_stale` for
   ghost-entry retention; `core/target_detection.py::resolve_effective_target_decision`
   for literal `-t` handling; `core/scope.py` for `Path.home()` derivation)
   rather than re-running an install. Unpack both wheels into an empty scratch
   folder and compare with `/usr/bin/diff -u`:

   ```sh
   for v in <old> <new>; do
     uv run --no-project --with pip python -I -m pip download "apm-cli==$v" --no-deps -d "$v" -q
     (cd "$v" && unzip -qo ./*.whl)
   done
   /usr/bin/diff -u <old>/apm_cli/core/scope.py <new>/apm_cli/core/scope.py
   ```
4. **Rewrite `docs/apm-behavior.md` section by section.** Replace each
   section's content with what the new version does. Bump the version in
   `apm-range.json`: `ceiling` after step 2, `sourceRead` after step 3. Set
   the same range in `README.md`. Raise `floor` only in its own reviewed pull
   request. Never append version deltas — `git log` on the file
   is the changelog. A claim that no longer holds is rewritten, not
   annotated.
5. **Sweep the dependents.**
   - ADR-0013: does apm now prune ghost entries? If so the `rm` becomes more
     necessary, not less — see the "both halves" clause before touching
     anything.
   - ADR-0014: has the ref grammar or host gate changed?
   - `CLAUDE_CONFIG_DIR`: re-run the folder switch and the uninstall of
     #1872 and #1947; since 0.38.1 apm keeps the old copies and removes per folder.
   - Open bugs: re-measure every open issue whose title names an earlier apm
     version, in a sandbox `HOME`. Comment the result on the issue; close one
     the new version fixes, with that evidence, and rewrite the "What happens"
     of one that remains for the new version.
   - `LEARNINGS.md`: reconfirm or delete entries naming an apm version.
   - `.claude/rules/apm-driver.md`: do the imperatives still match the
     measured behavior?
6. **Commit** via `workflow-commit`, with the version bump named in the
   message.

## Revert

Revert an automerged bump that breaks `main` as one commit (ADR-0017). In
that commit, exclude the version in the apm rule of `renovate.json`, so
Renovate does not reopen and re-merge it; the next release opens a new bump:
`"allowedVersions": "!/^(0\\.40\\.0)$/"`. Add a later revert to the
alternation: `!/^(0\\.40\\.0|0\\.41\\.2)$/`.
