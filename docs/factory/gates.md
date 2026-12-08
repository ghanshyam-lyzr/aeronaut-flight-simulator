# Factory gates

Every factory PR passes these gates before merge. Gates 1-3 run in CI; the rest are checked by roles.

Note: the `Validate evidence JSON` job needs a push with `workflows` permission; see the PR description.

| # | Gate | Where | How |
|---|------|-------|-----|
| 1 | Test and build | CI job `Test and build` | `npm test`, `npm run test:wasm`, `npm run build`. Must not add failures beyond those already on main. |
| 2 | Evidence JSON | CI job `Validate evidence JSON` | Every `docs/**/*evidence*.json` must parse as JSON. Fast (no install); catches hand-edit typos. Reproduce locally: `python3 -c 'import json,sys; json.load(open(sys.argv[1]))' FILE`. |
| 3 | Definition of done | `.github/PULL_REQUEST_TEMPLATE.md` | Author ticks the checklist: focused change, tests, docs, evidence, visible verification. |
| 4 | Scope | Reviewer | Diff touches only the backlog item's `touches` paths. |
| 5 | Review | Reviewer role | Reads the diff against the brief; approves or requests changes. |
| 6 | QA | QA role | Exercises the change in the running app. |

Authors never merge their own PRs. To add a gate, add a CI job (do not edit `Test and build`) and a row here.
