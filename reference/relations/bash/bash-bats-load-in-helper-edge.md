---
id: bash-bats-load-in-helper-edge
language: bash
category: import
expectation: edge
cites: "bash-it test/test_helper.bash"
---

## Rule

bats counts `load` from the folder of the test, so in a helper the start is unknown, and one file of the project ends in `lib/x.bash`.

## Files

```bash path=app/helper.bash
load ../lib/x
```

```bash path=lib/x.bash
```

## Expect

- app/helper.bash:1 -> node:lib
- app/helper.bash:1 answers resolved lib/x.bash
