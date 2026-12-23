---
id: bash-bats-run-edge
language: bash
category: usage-site
expectation: edge
cites: "bats-core documentation, run"
---

## Rule

`run` of bats runs what follows it.

## Files

```bash path=app/a.bats
@test "x" {
  run "$BATS_TEST_DIRNAME/../tools/y.sh" -v
}
```

```bash path=tools/y.sh
```

## Expect

- app/a.bats:2 -> node:tools
- app/a.bats:2 answers resolved tools/y.sh
