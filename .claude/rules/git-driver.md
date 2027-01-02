---
paths:
  - "packages/core/src/git/**"
  - "packages/core/src/**/*-git*.ts"
  - "packages/core/src/deploy/git-origin*"
  - "packages/core/src/inventory/default-branch*"
  - "packages/core/src/inventory/clone-repository*"
  - "tests/git/**"
  - "tests/helpers/git-fixture.ts"
  - "scripts/fixture-harness.mjs"
---

# git driver

Measured on git 2.50.1 to 2.51. Captures of an empty repository:
`docs/research/552-empty-repo-and-scaffold-shape.md`.

- `git remote get-url origin` applies `insteadOf`: use it for where git connects.
  Identify an origin by its configured URL.
- Empty repository: read the default branch from the clone with
  `git symbolic-ref HEAD`. `ls-remote --symref <url> HEAD` prints nothing and exits
  0. `origin/HEAD` is absent, also after the first push.
- A local bare remote stands in for GitHub for clone, `origin/HEAD` and a push to
  the same branch only. After a first push of another branch, GitHub makes it the
  default; a bare remote leaves `HEAD` dangling.
- `GIT_CONFIG_COUNT` and its keys redirect apm's installs offline
  (`scripts/fixture-harness.mjs`). They stay active under
  `GIT_CONFIG_GLOBAL=/dev/null`: check both before you call a run isolated.
- A push into a local path drops `GIT_CONFIG_COUNT` for the receiving side. Put a
  setting for `receive-pack` in the bare repository's or the home's config file.
- Redirect only a GitHub name that exists: apm stops on a 404 from
  `api.github.com` before any git call. Use `fimoklei/maestro-fixture-harness`, and
  `pnpm smoke:ready --scenario` for deploy states.
