---
id: bash-source-suffix-removal-edge
language: bash
category: import
expectation: edge
cites: "POSIX.1-2024 Shell Command Language 2.6.2, removal of the smallest suffix"
---

## Rule

`${BASH_SOURCE[0]%/*}` cuts the name of the file off its path, which leaves its folder.

## Files

```bash path=app/a.sh
source "${BASH_SOURCE[0]%/*}/../lib/x.sh"
```

```bash path=lib/x.sh
```

## Expect

- app/a.sh:1 -> node:lib
- app/a.sh:1 answers resolved lib/x.sh
