---
paths:
  - "packages/core/src/**"
  - "packages/server/src/**"
  - "scripts/**"
---

# Security

- Maestro starts `apm`, `git`, `gh` and one folder-chooser helper per platform,
  and nothing else. Another executable, or another use of the helper, takes an
  ADR. Start the helper by absolute system path; pass input as an argument or
  environment variable, never in script text.
- A path from input stays inside one fixed root. The one exception is a
  registered repository: every endpoint that takes its path checks registry
  membership after `realpath`, before any filesystem or `apm` access.
- Never `eval` external data. YAML has no custom tags.
- Never log raw `apm` or `gh` output and never store a credential: the output may
  hold a token.
- Never put `apm`, `gh` or `git` prose in an HTTP response. A field derived from
  their output crosses only after a shape check where that output is first read.
- `apm` and `gh` get the ambient environment only, bar `CLAUDE_CONFIG_DIR` on a
  Remove retry (ADR-0019 §9), `COLUMNS` on `apm outdated`, and
  `GH_PROMPT_DISABLED` and `NO_COLOR` for `gh`. The dev smoke harness is exempt.
