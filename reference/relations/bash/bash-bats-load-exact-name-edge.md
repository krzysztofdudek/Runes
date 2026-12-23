---
id: bash-bats-load-exact-name-edge
language: bash
category: import
expectation: edge
cites: "bats-core documentation, load"
---

## Rule

`load` takes the name as written when there is no file with `.bash` added.

## Files

```bash path=app/a.bats
load '../lib/x.sh'
```

```bash path=lib/x.sh
```

## Expect

- app/a.bats:1 -> node:lib
- app/a.bats:1 answers resolved lib/x.sh
