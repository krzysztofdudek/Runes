---
id: bash-bats-load-edge
language: bash
category: import
expectation: edge
cites: "bats-core lib/bats-core/test_functions.bash, load"
---

## Rule

`load` of bats reads `x.bash` before `x`.

## Files

```bash path=app/a.bats
load ../lib/x
```

```bash path=lib/x.bash
```

```asset path=lib/x owner=tools
```

## Expect

- app/a.bats:1 -> node:lib
- app/a.bats:1 answers resolved lib/x.bash
