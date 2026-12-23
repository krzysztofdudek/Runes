---
id: bash-source-bare-name-edge
language: bash
category: import
expectation: edge
cites: "POSIX.1-2024 dot; Nix test scripts"
---

## Rule

A name alone is looked for beside the script and at the root.

## Files

```bash path=app/a.sh
source common.sh
```

```bash path=app/common.sh owner=lib
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved app/common.sh
