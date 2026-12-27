# Contributing

Issues and pull requests are welcome. Maestro is maintained by one person, so
please follow these steps. They keep your work from being wasted.

## 1. Open an issue first

Describe the bug or the change you want. Wait until the maintainer agrees to
it in the issue. A pull request without an agreed issue is closed.

Found a security problem? Do not open an issue. Follow [SECURITY.md](SECURITY.md).

## 2. Make the change

```sh
pnpm install
pnpm smoke
```

`pnpm smoke` starts Maestro against a sandbox, so it never touches your real
setup.

**Use the project's Node and pnpm versions.** This is for contributors; to
install and use Maestro you do not need it. `.nvmrc` names the Node version.
[mise](https://mise.jdx.dev/installing-mise.html) installs it on macOS and
Windows, once you let mise read `.nvmrc`. Install and
[activate mise](https://mise.jdx.dev/getting-started.html), then run this in
your clone:

```sh
mise settings add idiomatic_version_file_enable_tools node
mise install
npm install --global pnpm
```

`packageManager` in `package.json` names the pnpm version. pnpm 10 or newer
downloads and runs that version by itself. When `.nvmrc` changes, run the last
two commands again. A test run prints one line when your Node differs from
`.nvmrc`, and goes on.

**On Windows, in a clone older than `.gitattributes`:** git keeps the CRLF
files it already wrote, and lint fails on them. Pull `main`, then run:

```sh
pnpm line-endings --fix
```

It changes only the line endings of tracked files. Your staged, unstaged,
deleted and untracked work stays.

**On Windows, turn on Developer Mode:** some tests create symlinks, and
Windows refuses them without it. A test run then stops before the first test.
This opens the settings page:

```sh
start ms-settings:developers
```

Git has its own setting, `core.symlinks`. Git for Windows can set it to
`false`, also with Developer Mode on. Git then checks out a symlink from a
repository as a small text file. To get real symlinks in new clones:

```sh
git config --global core.symlinks true
```

A clone made while it was `false` keeps that value. Run
`git config core.symlinks true` inside it, then check the symlink out again.

Your pull request must:

- **Pass `pnpm verify`.** It runs lint, typecheck and all tests.
- **Include a test** for every change in behaviour.
- **Put code in the right package:**
  - `packages/core` — the product logic. Access to files, `apm`, `git` and
    `gh` goes through an interface here.
  - `packages/server` — HTTP routes only. It checks the request and calls
    `core`.
  - `packages/web` — the screen only. It talks to the server over HTTP.

## 3. Open the pull request

- Link the agreed issue (`Closes #123`).
- If you can, use a [Conventional Commit](https://www.conventionalcommits.org/)
  title, such as `fix: show the tag of a deployed skill`. Add `!` after the
  type (`feat!: …`) when the change breaks something users rely on. This is a
  request, not a requirement: the maintainer can fix the title on merge.
- CI starts on your pull request once the maintainer approves the run.

## License

By contributing, you agree that your contribution is licensed under the
[MIT License](LICENSE). There is no CLA to sign.
