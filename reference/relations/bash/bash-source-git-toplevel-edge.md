---
id: bash-source-git-toplevel-edge
language: bash
category: import
expectation: edge
cites: "asdf scripts/test.bash"
---

## Rule

`git rev-parse --show-toplevel` prints the root of the repository, so the path is counted from the root.

## Files

```bash path=app/a.sh
source "$(git rev-parse --show-toplevel)/lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
