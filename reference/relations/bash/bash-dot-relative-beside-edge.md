---
id: bash-dot-relative-beside-edge
language: bash
category: import
expectation: edge
cites: "git t/ test scripts, . ./test-lib.sh"
---

## Rule

A relative path is counted from the folder of the process. One file of the project ends in `lib/x.sh`.

## Files

```bash path=app/t1.sh
. ./../lib/x.sh
```

```bash path=lib/x.sh
```

## Expect

- app/t1.sh:1 -> node:lib
- app/t1.sh:1 answers resolved lib/x.sh
