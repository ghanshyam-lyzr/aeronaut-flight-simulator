# Aeronaut software factory

Alpha sub-sessions play four roles (planner, builder, reviewer, QA) and ship small pull requests from a backlog. An hourly routine starts each cycle.

## Pipeline

```mermaid
flowchart LR
  B[backlog.md] --> P[planner]
  P --> D[builder]
  D -->|PR| R[reviewer]
  R -->|changes| D
  R -->|approve| Q[QA]
  Q -->|qa-fail| D
  Q -->|qa-pass| M[merge after CI green]
  M -->|mark item x| B
```

1. **Backlog** - `docs/factory/backlog.md`, one item per line: `- [ ] ID | title | touches: path,path`.
2. **Plan** - the planner shrinks the next item and writes acceptance criteria.
3. **Build** - the builder implements it with tests and docs in one PR.
4. **Review** - the reviewer approves or requests changes.
5. **QA** - QA runs tests, build and the app, then comments `qa-pass` or `qa-fail`.
6. **Merge** - merged once CI (`.github/workflows/ci.yml`) is green and review and QA passed. Roles never merge; the routine or the user does.

## Roles
Briefs live in `docs/factory/roles/`: [planner](roles/planner.md), [builder](roles/builder.md), [reviewer](roles/reviewer.md), [qa](roles/qa.md). Each has purpose, inputs, steps, outputs, never-do and a brief template.

## Dispatch CLI
```sh
npm run factory -- status                          # open/done counts
npm run factory -- next [N]                        # next open items
npm run factory -- brief <role> [ITEM_ID]          # brief text
npm run factory -- dispatch <ITEM_ID> --role ROLE  # print the forge sub start command (--run to execute)
```

## Definition of done
- Behaviour matches the item and its acceptance criteria.
- New or changed behaviour has tests; `npm test` and `npm run test:wasm` add no failures versus `main`, and `npm run build` passes.
- The matching doc in `docs/` is updated.
- The backlog line is marked `[x]`.
- Review approved, QA `qa-pass`, CI green.

## Naming
- Branch: `factory/<item-id-lowercase>` (for example `factory/gforce-01`); factory infrastructure uses `factory/<topic>`.
- PR title: `<ID>: <title>`, base `main`.
- Sub-session name: `<role>-<id>` as produced by `dispatch`.

## Hourly routine
A routine (`forge routine`, never cron) runs every hour and starts one cycle:
1. `npm run factory -- status`; stop if nothing is open.
2. `npm run factory -- next` to choose an item whose `touches:` do not overlap an open factory PR.
3. `npm run factory -- dispatch <ID> --role builder --run`.
4. For open factory PRs, dispatch `reviewer`, then `qa`; send `changes` or `qa-fail` back to a builder.
5. Merge PRs that are approved, `qa-pass` and green, then mark the item done.
Operational logs stay in the routine's own session.
