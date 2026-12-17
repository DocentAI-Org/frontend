# Contributing

The rules for the code are in `AGENTS.md`; these are the conventions for branches, commits and
pull requests. Git hooks check them locally and the `PR conventions` workflow checks them on every
pull request.
The hooks in `.githooks/` are mirrored in the backend repository: change both together.

## Set up the hooks

`npm install` enables them (the `prepare` script runs `git config core.hooksPath .githooks`).

- `pre-commit`: refuses commits on `main` and `develop` and runs ESLint on staged scripts.
- `commit-msg`: checks the message format below.

## Branches

Branches start from `develop`, the default branch.

- A feature: its number and name, e.g. `001-mvp-prototype`.
- Anything else: `<type>/<name>`, e.g. `ci/commit-conventions`, `fix/chat-focus`.

## Commit messages

```text
<type>(<scope>): <description>

<optional body: why, not what>
```

- Types: `feat`, `fix`, `docs`, `test`, `build`, `ci`, `chore`, `refactor`, `perf`, `style`,
  `revert`. The scope is required and lowercase.
- Header of at most 72 characters, no trailing period.
- `feat` and `fix` reference their task IDs: `feat(chat): T012 citation sheet`.
- Changes to `AGENTS.md` rules: `docs(agents): …`, with the reason in the body.

## Pull requests

- Every PR targets `develop`, one per feature, squash-merged. The PR title becomes the
  commit, so it follows the same format (a task ID is not required in the title).
- The template asks for screenshots of UI changes, the Vercel preview and the pedagogy review.
- The description follows the template: summary, type, what changes, screenshots, how to
  verify, dependencies and merge order, risks and rollback, checks, and known gaps. CI fails if
  "Summary" or "How to verify" is empty. Write "None" or "n/a" in a section that does not apply.
- "How to verify" is written for a reviewer who has not followed the work: setup (and whether
  the backend is needed), the commands to run, and the manual steps with the expected result.

`git commit --no-verify` skips the local hooks; CI still checks every commit of the PR.

## Releases

`main` is what is deployed, and it changes only in a release; all work goes into `develop`.

1. A `build/release-X-Y-Z` pull request into `develop` sets the new version (`0.N.0`; `0.N.1`
   for an urgent fix, which also goes through `develop`).
2. A pull request from `develop` into `main`, titled `chore(release): vX.Y.Z`, lists what the
   release brings. It is merged with **Create a merge commit**, the only method allowed into
   `main`, so that `main` keeps one commit per release.
3. The merge commit is tagged `vX.Y.Z` and published as a GitHub release.

The backend and the frontend release together with the same version, the backend first: the
frontend's release pins the contract of the backend's tag.

## CI

`CI` runs lint, types, unit tests and the build on every pull request, and the app E2E suite
(3 shards) and the demo E2E suite for anything but documentation (`docs/`, `*.md`) and repository
tooling (`scripts/ci-changes.sh`). Pushes to `main` and `develop` run everything. The
`e2e` job sums up the E2E suites in one check, passed or not needed, which is the one the rules
of `develop` and `main` require with `checks` and `conventions`.
