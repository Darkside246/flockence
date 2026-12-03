# Rollback

Every modernization PR must say here how to undo it. Nothing in this programme is deployed without the owner's approval (D-01); the owner runs server commands. Before proposing deployment commands, re-read the service's working directory (`systemctl show flockence --no-pager -p User -p Group -p WorkingDirectory -p ExecStart`) as AGENTS.md requires.

| PR / slice | Code rollback | Data or schema effect | Notes |
|---|---|---|---|
| Phase 0 foundation (docs, formula registry, livability and uniformity functions) | Revert the merge commit; redeploy the previous revision. | None: no schema change, no stored value changes. Livability is computed on read. | Only visible effect: a flock whose losses exceed the birds joined (impossible under the ledger) shows a blank livability instead of a negative one. |
