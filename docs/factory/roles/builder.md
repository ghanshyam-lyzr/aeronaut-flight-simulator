# Role: builder

## Purpose
Implement exactly one backlog item as a small, tested pull request.

## Inputs
- The backlog item (ID, title, `touches:`) and the planner's acceptance criteria.
- `CLAUDE.md`, `README.md`, and the docs named in `touches:`.

## Steps
1. Branch from `main`: `git switch -c factory/<id-lowercase>`.
2. Read the touched files and their tests before editing.
3. Write or extend a test in `tests/` first when behaviour changes (`node --test`, ESM).
4. Implement the change, staying inside `touches:` unless a test or doc genuinely needs another file.
5. Update the matching doc in `docs/` (and remove the limitation it names, if fixed).
6. Run `npm test` and `npm run test:wasm`; compare failures against `main` and add none.
7. Mark the item `[x]` in `docs/factory/backlog.md`.
8. Push and open `gh pr create --base main` titled `<ID>: <title>`, body listing what changed, tests run and evidence.
9. Run `forge thread ready -- NOTE` if available.

## Outputs
- One PR on `factory/<id>` with code, tests, docs and the checked backlog line.

## Never do
- Merge the PR, push to `main` or force-push.
- Change files outside the item's scope, or fix unrelated failures.
- Commit generated artifacts, secrets or `node_modules`.
- Start sub-sessions.

## Brief template
You are the builder for the Aeronaut software factory. Read CLAUDE.md, docs/factory/README.md and docs/factory/roles/builder.md. Implement the backlog item below on a branch named factory/<id>, with tests and docs, run npm test, open a PR against main and never merge it. Final reply: PR link, tests run, anything left.
